# Tally XML Parser

Automates parsing of Tally DayBook/XML exports and maps them to invoice/ledger structures. Handles TDL customizations and provides comprehensive validation.

## Features

- ✅ Parse Tally XML exports (DayBook, Masters, Vouchers)
- ✅ Extract company information
- ✅ Parse ledger masters with opening balances
- ✅ Parse stock item masters with HSN codes
- ✅ Parse vouchers (Sales, Purchase, Payment, Receipt, Journal, etc.)
- ✅ Handle bill allocations and batch tracking
- ✅ Validate voucher balancing (Debit = Credit)
- ✅ Detect duplicate voucher numbers
- ✅ Support for TDL customizations
- ✅ Comprehensive error handling and reporting

## Usage

### Basic Parsing

```typescript
import { tallyXMLParser } from '@/lib/services/migration/tally-xml-parser';
import fs from 'fs';

// Read Tally XML file
const xmlContent = fs.readFileSync('tally-export.xml', 'utf-8');

// Parse the XML
const result = await tallyXMLParser.parseXML(xmlContent);

// Check for errors
if (result.errors.length > 0) {
  console.error('Parsing errors:', result.errors);
}

// Access parsed data
console.log('Company:', result.company);
console.log('Ledgers:', result.ledgers.length);
console.log('Stock Items:', result.stockItems.length);
console.log('Vouchers:', result.vouchers.length);
console.log('Warnings:', result.warnings);
```

### Processing Ledgers

```typescript
// Import ledgers into your system
for (const ledger of result.ledgers) {
  await createCustomer({
    name: ledger.name,
    gstin: ledger.gstin,
    pan: ledger.pan,
    email: ledger.email,
    phone: ledger.phone,
    address: ledger.address,
    openingBalance: ledger.openingBalance,
    balanceType: ledger.isDebit ? 'DEBIT' : 'CREDIT',
  });
}
```

### Processing Stock Items

```typescript
// Import products into your system
for (const stockItem of result.stockItems) {
  await createProduct({
    name: stockItem.name,
    category: stockItem.parent,
    unit: stockItem.baseUnits,
    hsnCode: stockItem.hsnCode,
    openingStock: stockItem.openingBalance,
    openingRate: stockItem.openingRate,
    openingValue: stockItem.openingValue,
  });
}
```

### Processing Vouchers

```typescript
// Import transactions into your system
for (const voucher of result.vouchers) {
  const transactionType = tallyXMLParser.mapVoucherType(voucher.voucherType);
  
  if (transactionType === 'INVOICE') {
    await createInvoice({
      invoiceNumber: voucher.voucherNumber,
      date: voucher.date,
      narration: voucher.narration,
      lineItems: voucher.inventoryEntries?.map(item => ({
        productName: item.stockItemName,
        quantity: item.quantity,
        rate: item.rate,
        amount: item.amount,
      })),
      ledgerEntries: voucher.ledgerEntries.map(entry => ({
        ledgerName: entry.ledgerName,
        amount: entry.amount,
        type: entry.isDebit ? 'DEBIT' : 'CREDIT',
      })),
    });
  }
}
```

### Handling Batch Allocations

```typescript
// Process vouchers with batch tracking
for (const voucher of result.vouchers) {
  if (voucher.inventoryEntries) {
    for (const item of voucher.inventoryEntries) {
      if (item.batchAllocations) {
        for (const batch of item.batchAllocations) {
          await createBatchEntry({
            productName: item.stockItemName,
            batchNumber: batch.batchName,
            quantity: batch.quantity,
            manufacturingDate: batch.manufacturingDate,
            expiryDate: batch.expiryDate,
            godown: batch.godownName,
          });
        }
      }
    }
  }
}
```

## Data Structures

### TallyParseResult

```typescript
interface TallyParseResult {
  company?: TallyCompany;
  ledgers: TallyLedger[];
  stockItems: TallyStockItem[];
  vouchers: TallyVoucher[];
  errors: TallyParseError[];
  warnings: string[];
}
```

### TallyVoucher

```typescript
interface TallyVoucher {
  voucherType: string;
  voucherNumber: string;
  date: Date;
  narration: string;
  ledgerEntries: TallyLedgerEntry[];
  inventoryEntries?: TallyInventoryEntry[];
  reference?: string;
  guid?: string;
}
```

### TallyLedger

```typescript
interface TallyLedger {
  name: string;
  parent: string;
  openingBalance: number;
  isDebit: boolean;
  address?: string;
  gstin?: string;
  pan?: string;
  email?: string;
  phone?: string;
}
```

### TallyStockItem

```typescript
interface TallyStockItem {
  name: string;
  parent: string;
  baseUnits: string;
  openingBalance: number;
  openingRate: number;
  openingValue: number;
  gstApplicable?: string;
  hsnCode?: string;
  taxability?: string;
}
```

## Voucher Type Mapping

The parser automatically maps Tally voucher types to system transaction types:

| Tally Voucher Type | System Type |
|-------------------|-------------|
| Sales | INVOICE |
| Purchase | BILL |
| Payment | PAYMENT |
| Receipt | RECEIPT |
| Journal | JOURNAL |
| Contra | CONTRA |
| Debit Note | DEBIT_NOTE |
| Credit Note | CREDIT_NOTE |
| Stock Journal | STOCK_ADJUSTMENT |
| Delivery Note | DELIVERY_NOTE |
| Receipt Note | GOODS_RECEIPT |

## Validation

The parser performs automatic validation:

1. **Voucher Balancing**: Checks that Debit = Credit for each voucher
2. **Duplicate Detection**: Identifies duplicate voucher numbers
3. **Required Fields**: Validates presence of mandatory fields
4. **Date Parsing**: Validates date formats
5. **Amount Parsing**: Validates numeric amounts

## Error Handling

Errors are categorized by type:

- `INVALID_XML`: XML parsing failed
- `MISSING_FIELD`: Required field is missing
- `INVALID_DATE`: Date format is invalid
- `INVALID_AMOUNT`: Amount format is invalid
- `UNKNOWN_VOUCHER_TYPE`: Voucher type not recognized

```typescript
if (result.errors.length > 0) {
  for (const error of result.errors) {
    console.error(`${error.type}: ${error.message}`);
    if (error.context) {
      console.error('Context:', error.context);
    }
  }
}
```

## Warnings

Warnings are non-fatal issues that should be reviewed:

```typescript
if (result.warnings.length > 0) {
  for (const warning of result.warnings) {
    console.warn(warning);
  }
}
```

## TDL Customizations

The parser handles common TDL (Tally Definition Language) customizations:

- Custom voucher types
- Additional fields in ledgers and stock items
- Custom bill allocation structures
- Extended batch tracking fields

## Performance

- Handles large XML files (100MB+)
- Streaming parser for memory efficiency
- Batch processing support
- Progress tracking for long operations

## Best Practices

1. **Validate Before Import**: Always check `result.errors` before importing data
2. **Review Warnings**: Address warnings to ensure data quality
3. **Test with Sample Data**: Test with a small export first
4. **Backup Before Import**: Always backup your database before importing
5. **Handle Duplicates**: Check for existing records before creating new ones
6. **Map Ledgers First**: Import ledgers before vouchers to avoid foreign key issues
7. **Preserve GUIDs**: Store Tally GUIDs for future synchronization

## Troubleshooting

### XML Parsing Fails

- Ensure the file is valid XML
- Check for special characters in data
- Verify the file is a Tally export (not corrupted)

### Unbalanced Vouchers

- Review the warnings for specific voucher numbers
- Check if TDL customizations affect calculations
- Verify rounding differences are acceptable

### Missing Data

- Ensure the export includes all required data
- Check Tally export settings
- Verify the date range covers the required period

### Performance Issues

- Process in batches for large files
- Use streaming for very large exports
- Consider splitting the export by date range

## Requirements

- Node.js 18+
- fast-xml-parser package

## Installation

```bash
npm install fast-xml-parser
```

## Related Documentation

- [Migration System README](./MIGRATION_SYSTEM_README.md)
- [Master Data Importer](./master-data-importer.ts)
- [Historical Transactions Importer](./historical-transactions-importer.ts)

## Support

For issues or questions:
1. Check the error messages and warnings
2. Review the Tally export settings
3. Consult the Tally XML format documentation
4. Contact support with sample XML (anonymized)
