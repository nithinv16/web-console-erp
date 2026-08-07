# Staged Migration System - Implementation Guide

## Overview

The Staged Migration System provides a comprehensive, phased approach to importing data from legacy ERP systems, accounting software, and spreadsheets into the production-ready ERP system. This system ensures data integrity, validation, and traceability throughout the migration process.

## Architecture

The migration process is divided into 5 distinct phases, each building upon the previous:

```
Phase 1: Master Data Import
   ↓
Phase 2: Opening Balances Import
   ↓
Phase 3: Historical Transactions Import
   ↓
Phase 4: Contracts & Schemes Import
   ↓
Phase 5: Document Attachments Import
```

## Phase 1: Master Data Import

**Purpose:** Import foundational data required for all other operations.

**Components:**
- Products with UoM and conversion factors
- Customers with GSTIN validation
- Suppliers
- Tax masters (HSN codes with rates)
- Warehouses
- Price lists
- Chart of accounts

**Service:** `lib/services/migration/master-data-importer.ts`

**API Endpoint:** `POST /api/migration/projects/[id]/master-data`

**Example Usage:**

```typescript
import { masterDataImporter } from '@/lib/services/migration/master-data-importer';

const config = {
  projectId: 'migration-project-id',
  companyId: 'company-id',
  userId: 'user-id',
  includeProducts: true,
  includeCustomers: true,
  includeSuppliers: true,
  includeTaxMasters: true,
  includeWarehouses: true,
  includePriceLists: true,
  includeChartOfAccounts: true
};

const data = {
  products: [
    {
      sku: 'PROD001',
      name: 'Product 1',
      uom: 'PCS',
      hsn_code: '1234',
      selling_price: 100
    }
  ],
  customers: [
    {
      name: 'Customer 1',
      gstin: '27AABCU9603R1ZM',
      customer_type: 'B2B',
      credit_limit: 100000
    }
  ]
  // ... other master data
};

const result = await masterDataImporter.importAllMasterData(config, data);
```

**Validation Rules:**
- SKU is required and must be unique
- Customer GSTIN must match format: `\d{2}[A-Z]{5}\d{4}[A-Z]{1}[A-Z\d]{1}[Z]{1}[A-Z\d]{1}`
- HSN codes should be 4-8 digits
- CGST + SGST should equal IGST for tax rates

## Phase 2: Opening Balances Import

**Purpose:** Import opening balances for stock and ledger accounts.

**Components:**
- Stock opening balances with batch/lot tracking
- Stock valuation
- Ledger opening balances
- Debit/Credit validation

**Service:** `lib/services/migration/opening-balances-importer.ts`

**API Endpoint:** `POST /api/migration/projects/[id]/opening-balances`

**Example Usage:**

```typescript
import { openingBalancesImporter } from '@/lib/services/migration/opening-balances-importer';

const config = {
  projectId: 'migration-project-id',
  companyId: 'company-id',
  userId: 'user-id',
  openingDate: '2024-04-01',
  includeStock: true,
  includeLedgers: true
};

const data = {
  stockBalances: [
    {
      sku: 'PROD001',
      warehouse_code: 'WH01',
      quantity: 100,
      unit_cost: 80,
      total_value: 8000,
      batch_number: 'BATCH001'
    }
  ],
  ledgerBalances: [
    {
      account_code: 'CASH',
      opening_balance: 50000,
      balance_type: 'DEBIT'
    },
    {
      account_code: 'CAPITAL',
      opening_balance: 50000,
      balance_type: 'CREDIT'
    }
  ]
};

const result = await openingBalancesImporter.importAllOpeningBalances(config, data);
```

**Validation Rules:**
- Quantity must be greater than 0
- Unit cost cannot be negative
- Total value should match quantity × unit cost
- **Critical:** Total debits must equal total credits
- Balance type must match account type (Assets/Expenses = DEBIT, Liabilities/Income = CREDIT)

## Phase 3: Historical Transactions Import

**Purpose:** Import historical transactions with date preservation.

**Components:**
- Invoices with auto GST classification
- Receipts with invoice matching
- Payments
- Transaction date and sequence preservation

**Service:** `lib/services/migration/historical-transactions-importer.ts`

**API Endpoint:** `POST /api/migration/projects/[id]/historical-transactions`

**Example Usage:**

```typescript
import { historicalTransactionsImporter } from '@/lib/services/migration/historical-transactions-importer';

const config = {
  projectId: 'migration-project-id',
  companyId: 'company-id',
  userId: 'user-id',
  startDate: '2023-04-01',
  endDate: '2024-03-31',
  includeInvoices: true,
  includeReceipts: true,
  includePayments: true,
  preserveSequence: true
};

const data = {
  invoices: [
    {
      invoice_number: 'INV001',
      invoice_date: '2024-01-15',
      customer_name: 'Customer 1',
      invoice_type: 'B2B',
      line_items: [
        {
          product_sku: 'PROD001',
          quantity: 10,
          unit_price: 100,
          hsn_code: '1234',
          tax_rate: 18
        }
      ],
      subtotal: 1000,
      tax_amount: 180,
      total_amount: 1180
    }
  ],
  receipts: [
    {
      receipt_number: 'REC001',
      receipt_date: '2024-01-20',
      customer_name: 'Customer 1',
      amount: 1180,
      payment_method: 'UPI',
      invoice_numbers: ['INV001']
    }
  ]
};

const result = await historicalTransactionsImporter.importAllHistoricalTransactions(config, data);
```

**Features:**
- Auto-creates customers if not found
- Auto-classifies GST invoices (B2B_REGULAR, B2B_UNREGISTERED, B2C_LARGE, B2C_SMALL)
- Matches receipts to invoices
- Preserves original transaction dates

## Phase 4: Contracts & Schemes Import

**Purpose:** Import pricing rules, contracts, and promotional schemes.

**Components:**
- Customer contracts with pricing rules
- Promotional schemes (flat discount, percentage, buy X get Y, volume slabs)
- Scheme validation and priority

**Service:** `lib/services/migration/contracts-schemes-importer.ts`

**API Endpoint:** `POST /api/migration/projects/[id]/contracts-schemes`

**Example Usage:**

```typescript
import { contractsSchemesImporter } from '@/lib/services/migration/contracts-schemes-importer';

const config = {
  projectId: 'migration-project-id',
  companyId: 'company-id',
  userId: 'user-id',
  includeContracts: true,
  includeSchemes: true
};

const data = {
  contracts: [
    {
      contract_number: 'CON001',
      customer_name: 'Customer 1',
      start_date: '2024-01-01',
      end_date: '2024-12-31',
      payment_terms: 30,
      credit_limit: 200000,
      pricing_rules: [
        {
          product_sku: 'PROD001',
          price: 95,
          min_quantity: 50
        }
      ]
    }
  ],
  schemes: [
    {
      scheme_name: 'Summer Sale 2024',
      scheme_type: 'percentage',
      start_date: '2024-06-01',
      end_date: '2024-06-30',
      rules: {
        discount_percentage: 15,
        applicable_products: ['PROD001', 'PROD002'],
        min_purchase_amount: 5000
      },
      priority: 1,
      can_stack: false
    }
  ]
};

const result = await contractsSchemesImporter.importAllContractsAndSchemes(config, data);
```

**Scheme Types:**
1. **flat_discount:** Fixed amount off (e.g., ₹100 off)
2. **percentage:** Percentage discount (e.g., 10% off)
3. **buy_x_get_y:** Buy X quantity, get Y free
4. **volume_slab:** Tiered discounts based on quantity

## Phase 5: Document Attachments Import

**Purpose:** Import and link document attachments to transactions.

**Components:**
- Invoice PDFs
- Purchase orders
- Receipts
- Contracts
- Other documents

**Service:** `lib/services/migration/document-attachments-importer.ts`

**API Endpoint:** `POST /api/migration/projects/[id]/document-attachments`

**Example Usage:**

```typescript
import { documentAttachmentsImporter } from '@/lib/services/migration/document-attachments-importer';

const config = {
  projectId: 'migration-project-id',
  companyId: 'company-id',
  userId: 'user-id',
  storageBasePath: '/migration/documents'
};

const documents = [
  {
    file_name: 'INV001.pdf',
    file_path: '/source/invoices/INV001.pdf',
    file_type: 'PDF',
    document_type: 'INVOICE',
    reference_type: 'invoice',
    reference_number: 'INV001',
    description: 'Invoice PDF',
    file_size: 102400
  }
];

const result = await documentAttachmentsImporter.importAllDocumentAttachments(config, documents);
```

**Supported Document Types:**
- INVOICE
- PURCHASE_ORDER
- RECEIPT
- CONTRACT
- OTHER

**Supported File Types:**
- PDF
- IMAGE
- EXCEL
- WORD
- OTHER

## Complete Migration Workflow

### Step 1: Create Migration Project

```typescript
// POST /api/migration/projects
const project = await fetch('/api/migration/projects', {
  method: 'POST',
  body: JSON.stringify({
    name: 'Legacy System Migration',
    source_system: 'Tally ERP',
    description: 'Migrating from Tally to new ERP'
  })
});
```

### Step 2: Import Master Data

```typescript
// POST /api/migration/projects/[id]/master-data
await fetch(`/api/migration/projects/${projectId}/master-data`, {
  method: 'POST',
  body: JSON.stringify({
    products: [...],
    customers: [...],
    suppliers: [...],
    // ... other master data
  })
});
```

### Step 3: Import Opening Balances

```typescript
// POST /api/migration/projects/[id]/opening-balances
await fetch(`/api/migration/projects/${projectId}/opening-balances`, {
  method: 'POST',
  body: JSON.stringify({
    openingDate: '2024-04-01',
    stockBalances: [...],
    ledgerBalances: [...]
  })
});
```

### Step 4: Import Historical Transactions

```typescript
// POST /api/migration/projects/[id]/historical-transactions
await fetch(`/api/migration/projects/${projectId}/historical-transactions`, {
  method: 'POST',
  body: JSON.stringify({
    startDate: '2023-04-01',
    endDate: '2024-03-31',
    invoices: [...],
    receipts: [...],
    payments: [...]
  })
});
```

### Step 5: Import Contracts & Schemes

```typescript
// POST /api/migration/projects/[id]/contracts-schemes
await fetch(`/api/migration/projects/${projectId}/contracts-schemes`, {
  method: 'POST',
  body: JSON.stringify({
    contracts: [...],
    schemes: [...]
  })
});
```

### Step 6: Import Document Attachments

```typescript
// POST /api/migration/projects/[id]/document-attachments
await fetch(`/api/migration/projects/${projectId}/document-attachments`, {
  method: 'POST',
  body: JSON.stringify({
    documents: [...]
  })
});
```

## Error Handling

All import services return a consistent result structure:

```typescript
interface ImportResult {
  success: boolean;
  totalRecords: number;
  successfulRecords: number;
  failedRecords: number;
  errors: Array<{
    row: number;
    field?: string;
    message: string;
    data?: any;
  }>;
  warnings: Array<{
    row: number;
    field?: string;
    message: string;
  }>;
  summary: {
    // Phase-specific summary data
  };
}
```

**Error Types:**
- **Validation Errors:** Required fields missing, invalid formats
- **Reference Errors:** Referenced entities not found (e.g., product SKU not found)
- **Business Rule Errors:** Debits ≠ Credits, negative quantities, etc.

**Warnings:**
- Non-critical issues that don't prevent import
- Data quality issues
- Recommendations

## Validation

Each phase includes pre-import validation:

```typescript
// Validate opening balances before import
const validation = await openingBalancesImporter.validateOpeningBalances(config, data);

if (!validation.valid) {
  console.error('Validation failed:', validation.errors);
  return;
}

// Proceed with import
const result = await openingBalancesImporter.importAllOpeningBalances(config, data);
```

## Audit Trail

All import operations are logged to the `migration_audit_log` table:

```sql
SELECT * FROM migration_audit_log
WHERE project_id = 'migration-project-id'
ORDER BY created_at DESC;
```

Each log entry includes:
- Action performed
- User who performed it
- Timestamp
- Detailed summary of results

## Staging Data

All imported data is logged to `migration_staging_data` for traceability:

```sql
SELECT * FROM migration_staging_data
WHERE project_id = 'migration-project-id'
AND entity_type = 'product';
```

## Project Status Workflow

```
draft
  ↓
importing_masters
  ↓
masters_imported
  ↓
importing_opening_balances
  ↓
opening_balances_imported
  ↓
importing_transactions
  ↓
transactions_imported
  ↓
importing_contracts_schemes
  ↓
contracts_schemes_imported
  ↓
importing_documents
  ↓
documents_imported
  ↓
completed
```

## Best Practices

### 1. Import in Sequence
Always follow the phase order. Each phase depends on data from previous phases.

### 2. Validate Before Import
Use validation endpoints to catch errors before attempting import.

### 3. Handle Errors Gracefully
Review error reports and fix data issues before retrying.

### 4. Monitor Progress
Check project status and audit logs regularly.

### 5. Backup Before Migration
Always backup existing data before starting migration.

### 6. Test with Sample Data
Test the migration process with a small dataset first.

### 7. Verify Balances
After importing opening balances, verify that debits equal credits.

### 8. Preserve Dates
Use `preserveSequence: true` to maintain original transaction dates.

## Troubleshooting

### Issue: Debits Don't Equal Credits

**Solution:** Review ledger opening balances. Ensure all accounts are included and balance types are correct.

```typescript
const validation = await openingBalancesImporter.validateOpeningBalances(config, data);
console.log('Total Debits:', validation.summary.totalDebits);
console.log('Total Credits:', validation.summary.totalCredits);
console.log('Difference:', validation.summary.totalDebits - validation.summary.totalCredits);
```

### Issue: Product Not Found

**Solution:** Ensure products are imported in Phase 1 before importing transactions.

```typescript
// Check if product exists
const { data: product } = await supabase
  .from('products')
  .select('id')
  .eq('company_id', companyId)
  .eq('sku', 'PROD001')
  .single();

if (!product) {
  console.error('Product PROD001 not found. Import products first.');
}
```

### Issue: GSTIN Validation Failed

**Solution:** Verify GSTIN format matches Indian GST format.

```typescript
const gstinRegex = /^\d{2}[A-Z]{5}\d{4}[A-Z]{1}[A-Z\d]{1}[Z]{1}[A-Z\d]{1}$/;
if (!gstinRegex.test(gstin)) {
  console.error('Invalid GSTIN format:', gstin);
}
```

## Performance Considerations

### Batch Processing
For large datasets (>10,000 records), consider batch processing:

```typescript
const batchSize = 1000;
for (let i = 0; i < products.length; i += batchSize) {
  const batch = products.slice(i, i + batchSize);
  await masterDataImporter.importProducts(config, batch);
}
```

### Parallel Imports
Independent entities can be imported in parallel:

```typescript
await Promise.all([
  masterDataImporter.importProducts(config, products),
  masterDataImporter.importWarehouses(config, warehouses),
  masterDataImporter.importTaxMasters(config, taxMasters)
]);
```

## Related Files

### Services
- `lib/services/migration/master-data-importer.ts`
- `lib/services/migration/opening-balances-importer.ts`
- `lib/services/migration/historical-transactions-importer.ts`
- `lib/services/migration/contracts-schemes-importer.ts`
- `lib/services/migration/document-attachments-importer.ts`

### API Routes
- `app/api/migration/projects/[id]/master-data/route.ts`
- `app/api/migration/projects/[id]/opening-balances/route.ts`
- `app/api/migration/projects/[id]/opening-balances/validate/route.ts`
- `app/api/migration/projects/[id]/historical-transactions/route.ts`
- `app/api/migration/projects/[id]/contracts-schemes/route.ts`
- `app/api/migration/projects/[id]/document-attachments/route.ts`

### Database
- `sql/data_migration_system.sql` - Complete schema

### Documentation
- `TASK_13_MIGRATION_SYSTEM_COMPLETION.md` - Phase 1 (Infrastructure)
- `STAGED_MIGRATION_README.md` - This document

## Support

For questions or issues:
1. Review this documentation
2. Check error messages and warnings
3. Review audit logs
4. Contact development team

---

**Version:** 1.0  
**Last Updated:** November 2024  
**Status:** Complete - All 5 phases implemented
