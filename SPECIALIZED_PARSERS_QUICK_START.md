# Specialized Parsers - Quick Start Guide

Quick reference for using the specialized parsers and automation tools.

## Installation

```bash
# Install required dependencies
npm install csv-parse fast-xml-parser xlsx
```

## 1. Tally XML Parser

### Import from Tally

```typescript
import { tallyXMLParser } from '@/lib/services/migration/tally-xml-parser';
import fs from 'fs';

// Read Tally XML export
const xmlContent = fs.readFileSync('tally-export.xml', 'utf-8');

// Parse
const result = await tallyXMLParser.parseXML(xmlContent);

// Check for errors
if (result.errors.length > 0) {
  console.error('Errors:', result.errors);
}

// Import data
console.log(`Found ${result.ledgers.length} ledgers`);
console.log(`Found ${result.stockItems.length} stock items`);
console.log(`Found ${result.vouchers.length} vouchers`);
```

### Supported Data

- Company information
- Ledger masters (customers, suppliers, accounts)
- Stock items (products with HSN codes)
- Vouchers (sales, purchase, payment, receipt, journal)
- Bill allocations
- Batch tracking

## 2. Bank Statement Parser

### Parse Bank Statement

```typescript
import { bankStatementParser } from '@/lib/services/migration/bank-statement-parser';

// Parse CSV (auto-detect bank)
const result = await bankStatementParser.parseCSV(csvContent);

// Or specify bank
const result = await bankStatementParser.parseCSV(csvContent, 'HDFC Bank');

// Parse Excel
const fileBuffer = fs.readFileSync('statement.xlsx');
const result = await bankStatementParser.parseExcel(fileBuffer);

// Access transactions
for (const txn of result.transactions) {
  console.log(`${txn.date}: ${txn.description} - ₹${txn.credit || txn.debit}`);
}
```

### Supported Banks

- HDFC Bank
- ICICI Bank
- State Bank of India (SBI)
- Axis Bank
- Kotak Mahindra Bank
- Punjab National Bank (PNB)
- Bank of Baroda
- Yes Bank

## 3. Invoice OCR Service

### Extract from Image

```typescript
import { invoiceOCRService } from '@/lib/services/migration/invoice-ocr-service';

// Read image
const imageBuffer = fs.readFileSync('invoice.jpg');

// Extract with enhancement
const result = await invoiceOCRService.extractFromImage(imageBuffer, {
  enhance: true,
  provider: 'tesseract', // or 'google', 'azure', 'aws'
});

// Check confidence
if (result.needsVerification) {
  console.log('Low confidence fields:', result.verificationFields);
}

// Access data
console.log('Vendor:', result.data.vendorName);
console.log('GSTIN:', result.data.vendorGSTIN);
console.log('Invoice #:', result.data.invoiceNumber);
console.log('Total:', result.data.totalAmount);
console.log('Line Items:', result.data.lineItems.length);
```

### Extract from PDF

```typescript
const pdfBuffer = fs.readFileSync('invoice.pdf');
const result = await invoiceOCRService.extractFromPDF(pdfBuffer);
```

## 4. Bulk CSV Importer

### Basic Import

```typescript
import { bulkCSVImporter } from '@/lib/services/migration/bulk-csv-importer';

const result = await bulkCSVImporter.importFromFile('data.csv', {
  batchSize: 1000,
  onBatchComplete: async (batch, batchNumber) => {
    // Process batch
    await insertRecords(batch);
    console.log(`Batch ${batchNumber}: ${batch.length} records`);
  },
  onProgress: (progress) => {
    console.log(`${progress.percentage.toFixed(1)}% complete`);
  },
});

console.log(`Success: ${result.successfulRows} rows`);
console.log(`Failed: ${result.failedRows} rows`);
```

### With Validation

```typescript
const result = await bulkCSVImporter.importFromFile('products.csv', {
  validateRow: (row, rowNumber) => {
    const errors = [];
    
    if (!row.name) errors.push('Name required');
    if (!row.price) errors.push('Price required');
    
    return {
      valid: errors.length === 0,
      errors,
    };
  },
  onBatchComplete: async (batch) => {
    await createProducts(batch);
  },
});
```

### With Transformation

```typescript
const result = await bulkCSVImporter.importFromFile('customers.csv', {
  transformRow: (row) => ({
    name: row.name.trim().toUpperCase(),
    email: row.email?.toLowerCase(),
    phone: row.phone?.replace(/\D/g, ''),
    gstin: row.gstin?.toUpperCase(),
  }),
  onBatchComplete: async (batch) => {
    await createCustomers(batch);
  },
});
```

## Common Workflows

### 1. Tally to System Migration

```typescript
// Step 1: Parse Tally XML
const tallyData = await tallyXMLParser.parseXML(xmlContent);

// Step 2: Import ledgers (customers/suppliers)
for (const ledger of tallyData.ledgers) {
  await createCustomer({
    name: ledger.name,
    gstin: ledger.gstin,
    openingBalance: ledger.openingBalance,
  });
}

// Step 3: Import stock items (products)
for (const item of tallyData.stockItems) {
  await createProduct({
    name: item.name,
    hsnCode: item.hsnCode,
    openingStock: item.openingBalance,
  });
}

// Step 4: Import vouchers (transactions)
for (const voucher of tallyData.vouchers) {
  const type = tallyXMLParser.mapVoucherType(voucher.voucherType);
  await createTransaction(type, voucher);
}
```

### 2. Bank Reconciliation

```typescript
// Step 1: Parse bank statement
const bankData = await bankStatementParser.parseCSV(csvContent);

// Step 2: Match transactions
for (const txn of bankData.transactions) {
  if (txn.credit) {
    // Find matching invoice
    const invoice = await findInvoiceByAmount(txn.credit, txn.date);
    
    if (invoice) {
      // Record payment
      await recordPayment({
        invoiceId: invoice.id,
        amount: txn.credit,
        date: txn.date,
        reference: txn.referenceNumber,
      });
    }
  }
}
```

### 3. Invoice Data Capture

```typescript
// Step 1: Extract from image
const ocrResult = await invoiceOCRService.extractFromImage(imageBuffer);

// Step 2: Verify if needed
if (ocrResult.needsVerification) {
  await queueForVerification(ocrResult);
} else {
  // Step 3: Create invoice
  await createInvoice({
    vendorName: ocrResult.data.vendorName,
    vendorGSTIN: ocrResult.data.vendorGSTIN,
    invoiceNumber: ocrResult.data.invoiceNumber,
    invoiceDate: ocrResult.data.invoiceDate,
    lineItems: ocrResult.data.lineItems,
    totalAmount: ocrResult.data.totalAmount,
  });
}
```

### 4. Bulk Data Import

```typescript
// Step 1: Validate CSV
const validation = await bulkCSVImporter.validateCSV('data.csv', {
  requiredColumns: ['name', 'email'],
});

if (!validation.valid) {
  console.error('Invalid CSV:', validation.errors);
  return;
}

// Step 2: Estimate time
const estimate = await bulkCSVImporter.estimateImportTime('data.csv');
console.log(`Will take ~${(estimate.estimatedDuration / 60).toFixed(1)} minutes`);

// Step 3: Import
const result = await bulkCSVImporter.importFromFile('data.csv', {
  batchSize: 1000,
  onBatchComplete: async (batch) => {
    await insertRecords(batch);
  },
});
```

## Error Handling

### Check for Errors

```typescript
if (result.errors.length > 0) {
  console.error('Import errors:');
  for (const error of result.errors) {
    console.error(`Row ${error.rowNumber}: ${error.errors.join(', ')}`);
  }
}
```

### Handle Warnings

```typescript
if (result.warnings.length > 0) {
  console.warn('Import warnings:');
  for (const warning of result.warnings) {
    console.warn(warning);
  }
}
```

## Progress Tracking

### Simple Progress

```typescript
const result = await bulkCSVImporter.importFromFile('data.csv', {
  onProgress: (progress) => {
    console.log(`${progress.percentage.toFixed(1)}% complete`);
  },
});
```

### Detailed Progress

```typescript
const progressTracker = bulkCSVImporter.createProgressTracker(100000);

const result = await bulkCSVImporter.importFromFile('data.csv', {
  onProgress: progressTracker,
});

// Output:
// Progress: 1,000/100,000 rows (1.0%) | 500 rows/sec | Success: 1,000 | Failed: 0 | Batch: 1 | ETA: 3m 18s
```

## Best Practices

### 1. Validate Before Import

```typescript
// Always validate structure first
const validation = await bulkCSVImporter.validateCSV('data.csv');
if (!validation.valid) {
  console.error('Invalid CSV');
  return;
}

// Then import
const result = await bulkCSVImporter.importFromFile('data.csv', {
  // ... options
});
```

### 2. Use Batch Processing

```typescript
// Process in batches for better performance
const result = await bulkCSVImporter.importFromFile('data.csv', {
  batchSize: 1000, // Adjust based on record size
  onBatchComplete: async (batch) => {
    // Use bulk insert
    await insertManyRecords(batch);
  },
});
```

### 3. Handle Low Confidence OCR

```typescript
const result = await invoiceOCRService.extractFromImage(imageBuffer);

if (result.needsVerification) {
  // Queue for human verification
  await createVerificationTask({
    data: result.data,
    fieldsToVerify: result.verificationFields,
  });
} else {
  // Auto-import
  await createInvoice(result.data);
}
```

### 4. Monitor Memory Usage

```typescript
const result = await bulkCSVImporter.importFromFile('large-file.csv', {
  onProgress: (progress) => {
    if (progress.currentBatch % 10 === 0) {
      const memUsage = process.memoryUsage();
      console.log(`Memory: ${bulkCSVImporter.formatMemorySize(memUsage.heapUsed)}`);
    }
  },
});
```

## Troubleshooting

### Tally Parser Issues
- Ensure XML is valid Tally export
- Check for TDL customizations
- Verify voucher balancing

### Bank Parser Issues
- Verify bank is supported
- Check CSV format matches template
- Validate date formats

### OCR Issues
- Use image enhancement for poor quality
- Increase confidence threshold
- Use production OCR provider

### CSV Import Issues
- Reduce batch size if out of memory
- Check validation rules
- Monitor progress for stalls

## Support

For detailed documentation, see:
- [Tally XML Parser README](./lib/services/migration/TALLY_XML_PARSER_README.md)
- [Bank Statement Parser README](./lib/services/migration/BANK_STATEMENT_PARSER_README.md)
- [Invoice OCR README](./lib/services/migration/INVOICE_OCR_README.md)
- [Bulk CSV Importer README](./lib/services/migration/BULK_CSV_IMPORTER_README.md)
