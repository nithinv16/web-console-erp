# Migration Import Templates

This folder contains pre-built import templates for migrating data from various ERP systems to our platform.

## Available Templates

### 1. Tally XML Import Template
- **File:** `tally-xml-template.xml`
- **Description:** Template for exporting data from Tally ERP 9 or Tally Prime
- **Supported Data:** Ledgers, Vouchers, Stock Items, Stock Groups, Units

### 2. Odoo CSV Import Template
- **Files:** `odoo-*.csv`
- **Description:** CSV templates for migrating from Odoo ERP
- **Supported Data:** Products, Customers, Suppliers, Invoices, Inventory

### 3. Excel Import Template
- **File:** `excel-import-template.xlsx`
- **Description:** Universal Excel template with validation rules
- **Supported Data:** All master data and transactions

### 4. QuickBooks Import Template
- **Files:** `quickbooks-*.csv`
- **Description:** CSV templates for migrating from QuickBooks
- **Supported Data:** Chart of Accounts, Customers, Vendors, Transactions

### 5. Zoho Books Import Template
- **Files:** `zoho-*.csv`
- **Description:** CSV templates for migrating from Zoho Books
- **Supported Data:** Contacts, Items, Invoices, Bills

## How to Use

1. Download the appropriate template for your source system
2. Fill in your data following the format and validation rules
3. Upload the file through the Migration Portal at `/migration`
4. Review the validation report and fix any errors
5. Confirm the import to complete the migration

## Template Structure

Each template includes:
- **Header Row:** Column names matching our system fields
- **Sample Data:** Example rows showing correct format
- **Validation Rules:** Data type, required fields, format constraints
- **Instructions Sheet:** Detailed guidance on filling the template

## Support

For assistance with migration:
- Email: support@example.com
- Phone: +91-XXXX-XXXXXX
- Documentation: `/docs/migration/`
