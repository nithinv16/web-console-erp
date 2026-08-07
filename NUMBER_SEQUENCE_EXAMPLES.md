# Number Sequence Configuration Examples

## Real-World Examples

This document provides practical examples of number sequence configurations for various business scenarios.

---

## Example 1: Standard Purchase Orders

### Business Requirement
Generate purchase order numbers that:
- Start with "PO"
- Include the year
- Reset annually
- Support up to 999,999 orders per year

### Configuration
```
Sequence Name: purchase_order
Description: Purchase Order Number Sequence
Prefix: PO{YYYY}
Suffix: (empty)
Padding: 6
Increment By: 1
Reset Frequency: Yearly
```

### Generated Numbers
```
PO2024000001
PO2024000002
PO2024000003
...
PO2024999999
PO2025000001  ← Resets on Jan 1, 2025
```

---

## Example 2: Daily Delivery Notes

### Business Requirement
Generate delivery notes that:
- Include full date (YYYYMMDD)
- Reset daily
- Support up to 999 deliveries per day

### Configuration
```
Sequence Name: delivery_note
Description: Daily Delivery Note Numbering
Prefix: DN{YYYYMMDD}
Suffix: (empty)
Padding: 3
Increment By: 1
Reset Frequency: Daily
```

### Generated Numbers
```
DN202412310001
DN202412310002
DN202412310003
...
DN202412310999
DN202501010001  ← Resets on Jan 1, 2025
DN202501010002
```

---

## Example 3: Monthly Invoice Numbers

### Business Requirement
Generate invoices that:
- Start with "INV"
- Include year and month
- Reset monthly
- Support up to 9,999 invoices per month

### Configuration
```
Sequence Name: invoice
Description: Monthly Invoice Numbering
Prefix: INV-{YYYY}{MM}-
Suffix: (empty)
Padding: 4
Increment By: 1
Reset Frequency: Monthly
```

### Generated Numbers
```
INV-202412-0001
INV-202412-0002
...
INV-202412-9999
INV-202501-0001  ← Resets on Jan 1, 2025
```

---

## Example 4: Simple Sequential Employee IDs

### Business Requirement
Generate employee IDs that:
- Start with "EMP"
- Never reset
- Support up to 99,999 employees

### Configuration
```
Sequence Name: employee
Description: Employee ID Sequence
Prefix: EMP
Suffix: (empty)
Padding: 5
Increment By: 1
Reset Frequency: Never
```

### Generated Numbers
```
EMP00001
EMP00002
EMP00003
...
EMP99999
```

---

## Example 5: Quotations with Suffix

### Business Requirement
Generate quotation numbers that:
- Start with "QT"
- Include year
- End with two-digit year
- Reset yearly

### Configuration
```
Sequence Name: quotation
Description: Quotation Number Sequence
Prefix: QT{YYYY}
Suffix: -{YY}
Padding: 4
Increment By: 1
Reset Frequency: Yearly
```

### Generated Numbers
```
QT20240001-24
QT20240002-24
...
QT20249999-24
QT20250001-25  ← Resets on Jan 1, 2025
```

---

## Example 6: Branch-Specific Sales Orders

### Business Requirement
Generate sales orders for multiple branches:
- Each branch has its own sequence
- Include branch code
- Include year
- Reset yearly

### Configuration (Branch A)
```
Sequence Name: sales_order_branch_a
Description: Sales Orders - Branch A
Prefix: SO-A-{YYYY}
Suffix: (empty)
Padding: 6
Increment By: 1
Reset Frequency: Yearly
```

### Configuration (Branch B)
```
Sequence Name: sales_order_branch_b
Description: Sales Orders - Branch B
Prefix: SO-B-{YYYY}
Suffix: (empty)
Padding: 6
Increment By: 1
Reset Frequency: Yearly
```

### Generated Numbers
```
Branch A: SO-A-2024000001, SO-A-2024000002, ...
Branch B: SO-B-2024000001, SO-B-2024000002, ...
```

---

## Example 7: Production Orders with Shift

### Business Requirement
Generate production orders that:
- Include date
- Include shift indicator in suffix
- Reset daily

### Configuration (Day Shift)
```
Sequence Name: production_order_day
Description: Production Orders - Day Shift
Prefix: MO{YYYYMMDD}
Suffix: -D
Padding: 3
Increment By: 1
Reset Frequency: Daily
```

### Configuration (Night Shift)
```
Sequence Name: production_order_night
Description: Production Orders - Night Shift
Prefix: MO{YYYYMMDD}
Suffix: -N
Padding: 3
Increment By: 1
Reset Frequency: Daily
```

### Generated Numbers
```
Day Shift:   MO20241231001-D, MO20241231002-D, ...
Night Shift: MO20241231001-N, MO20241231002-N, ...
```

---

## Example 8: Fiscal Year-Based Accounting

### Business Requirement
Generate journal entries that:
- Start with "JE"
- Include fiscal year
- Reset at fiscal year start (April 1)

### Configuration
```
Sequence Name: journal_entry
Description: Journal Entry Numbering
Prefix: JE{YYYY}
Suffix: (empty)
Padding: 6
Increment By: 1
Reset Frequency: Fiscal Year
```

### Generated Numbers
```
JE2024000001  (FY 2024-25: Apr 1, 2024 - Mar 31, 2025)
JE2024000002
...
JE2025000001  ← Resets on Apr 1, 2025 (FY 2025-26)
```

---

## Example 9: Credit Notes

### Business Requirement
Generate credit notes that:
- Start with "CN"
- Include year and month
- Reset monthly
- Clearly distinguish from invoices

### Configuration
```
Sequence Name: credit_note
Description: Credit Note Numbering
Prefix: CN{YYYY}{MM}-
Suffix: (empty)
Padding: 4
Increment By: 1
Reset Frequency: Monthly
```

### Generated Numbers
```
CN202412-0001
CN202412-0002
...
CN202501-0001  ← Resets on Jan 1, 2025
```

---

## Example 10: Batch Numbers for Manufacturing

### Business Requirement
Generate batch numbers that:
- Start with "BATCH"
- Include date
- Include sequential number
- Never reset (for traceability)

### Configuration
```
Sequence Name: batch_number
Description: Manufacturing Batch Numbers
Prefix: BATCH{YYYYMMDD}
Suffix: (empty)
Padding: 4
Increment By: 1
Reset Frequency: Never
```

### Generated Numbers
```
BATCH202412310001
BATCH202412310002
BATCH202501010003  ← Continues from previous day
BATCH202501010004
```

---

## Example 11: Customer IDs with Prefix

### Business Requirement
Generate customer IDs that:
- Start with "CUST"
- Simple sequential
- Never reset
- Support large customer base

### Configuration
```
Sequence Name: customer
Description: Customer ID Sequence
Prefix: CUST
Suffix: (empty)
Padding: 8
Increment By: 1
Reset Frequency: Never
```

### Generated Numbers
```
CUST00000001
CUST00000002
CUST00000003
...
CUST99999999
```

---

## Example 12: Shipment Tracking Numbers

### Business Requirement
Generate shipment tracking numbers that:
- Start with "SHIP"
- Include year and month
- Include day in suffix
- Reset monthly

### Configuration
```
Sequence Name: shipment
Description: Shipment Tracking Numbers
Prefix: SHIP{YYYY}{MM}
Suffix: {DD}
Padding: 4
Increment By: 1
Reset Frequency: Monthly
```

### Generated Numbers
```
SHIP2024120001-31  (Dec 31, 2024)
SHIP2024120002-31
SHIP2025010001-01  ← Resets on Jan 1, 2025
SHIP2025010002-01
SHIP2025010001-02  ← Resets on Jan 2, 2025
```

---

## Example 13: Payment Receipts

### Business Requirement
Generate payment receipt numbers that:
- Start with "RCP"
- Include year
- Reset yearly
- Support high volume

### Configuration
```
Sequence Name: payment_receipt
Description: Payment Receipt Numbering
Prefix: RCP{YYYY}
Suffix: (empty)
Padding: 8
Increment By: 1
Reset Frequency: Yearly
```

### Generated Numbers
```
RCP202400000001
RCP202400000002
...
RCP202499999999
RCP202500000001  ← Resets on Jan 1, 2025
```

---

## Example 14: Work Orders with Priority

### Business Requirement
Generate work orders with priority levels:
- High priority: starts with "WO-H"
- Normal priority: starts with "WO-N"
- Low priority: starts with "WO-L"

### Configuration (High Priority)
```
Sequence Name: work_order_high
Description: High Priority Work Orders
Prefix: WO-H-{YYYY}
Suffix: (empty)
Padding: 5
Increment By: 1
Reset Frequency: Yearly
```

### Generated Numbers
```
High:   WO-H-202400001, WO-H-202400002, ...
Normal: WO-N-202400001, WO-N-202400002, ...
Low:    WO-L-202400001, WO-L-202400002, ...
```

---

## Example 15: Asset Tags

### Business Requirement
Generate asset tags that:
- Start with "ASSET"
- Include asset category code
- Never reset (permanent tags)

### Configuration (IT Equipment)
```
Sequence Name: asset_it
Description: IT Equipment Asset Tags
Prefix: ASSET-IT-
Suffix: (empty)
Padding: 6
Increment By: 1
Reset Frequency: Never
```

### Configuration (Furniture)
```
Sequence Name: asset_furniture
Description: Furniture Asset Tags
Prefix: ASSET-FUR-
Suffix: (empty)
Padding: 6
Increment By: 1
Reset Frequency: Never
```

### Generated Numbers
```
IT Equipment: ASSET-IT-000001, ASSET-IT-000002, ...
Furniture:    ASSET-FUR-000001, ASSET-FUR-000002, ...
```

---

## Comparison Table

| Use Case | Prefix | Suffix | Padding | Reset | Example |
|----------|--------|--------|---------|-------|---------|
| Purchase Orders | `PO{YYYY}` | - | 6 | Yearly | PO2024000001 |
| Daily Deliveries | `DN{YYYYMMDD}` | - | 3 | Daily | DN202412310001 |
| Monthly Invoices | `INV-{YYYY}{MM}-` | - | 4 | Monthly | INV-202412-0001 |
| Employee IDs | `EMP` | - | 5 | Never | EMP00001 |
| Quotations | `QT{YYYY}` | `-{YY}` | 4 | Yearly | QT20240001-24 |
| Journal Entries | `JE{YYYY}` | - | 6 | Fiscal Year | JE2024000001 |
| Batch Numbers | `BATCH{YYYYMMDD}` | - | 4 | Never | BATCH202412310001 |
| Shipments | `SHIP{YYYY}{MM}` | `{DD}` | 4 | Monthly | SHIP2024120001-31 |

---

## Tips for Choosing Configuration

### Padding Guidelines
- **1-3 digits**: Very low volume (< 1,000)
- **4 digits**: Low volume (< 10,000)
- **5-6 digits**: Medium volume (< 1,000,000)
- **7-8 digits**: High volume (< 100,000,000)
- **9+ digits**: Very high volume

### Reset Frequency Guidelines
- **Never**: Permanent IDs (employees, customers, assets)
- **Daily**: High-volume daily operations (deliveries, shipments)
- **Monthly**: Medium-volume monthly cycles (invoices, statements)
- **Yearly**: Annual cycles (purchase orders, sales orders)
- **Fiscal Year**: Accounting documents (journal entries, fiscal reports)

### Prefix Guidelines
- Keep it short (2-5 characters)
- Make it meaningful (PO = Purchase Order)
- Include year for yearly resets
- Include date for daily resets
- Use hyphens for readability

### Suffix Guidelines
- Use for additional context (shift, priority, location)
- Keep it short (1-3 characters)
- Consider using date components
- Use hyphens to separate from number

---

## Common Mistakes to Avoid

### ❌ Mistake 1: Yearly Reset Without Year in Format
```
Prefix: PO
Reset: Yearly
Result: PO000001, PO000002, ..., PO000001 (confusing!)
```

### ✅ Correct:
```
Prefix: PO{YYYY}
Reset: Yearly
Result: PO2024000001, PO2024000002, ..., PO2025000001 (clear!)
```

### ❌ Mistake 2: Insufficient Padding
```
Padding: 2
Result: Only supports 99 numbers before running out
```

### ✅ Correct:
```
Padding: 6
Result: Supports 999,999 numbers
```

### ❌ Mistake 3: Too Complex Format
```
Prefix: PO-{YYYY}-{MM}-{DD}-BRANCH-A-
Suffix: -APPROVED-{YY}
Result: PO-2024-12-31-BRANCH-A-000001-APPROVED-24 (too long!)
```

### ✅ Correct:
```
Prefix: PO-A-{YYYY}
Suffix: (empty)
Result: PO-A-2024000001 (clear and concise)
```

---

## Testing Your Configuration

Before activating a sequence, test it:

1. **Use the Preview Feature**
   - Check format with sample values
   - Verify placeholders are replaced correctly
   - Ensure length is appropriate

2. **Generate Test Numbers**
   - Create a test sequence
   - Generate a few numbers
   - Verify they meet requirements
   - Delete test sequence when done

3. **Consider Edge Cases**
   - What happens at year boundary?
   - What happens at month boundary?
   - What happens when padding is exceeded?
   - How will numbers sort?

---

## Summary

Number sequences are flexible and powerful. Choose configurations that:
- ✅ Are clear and unambiguous
- ✅ Support your expected volume
- ✅ Reset at appropriate intervals
- ✅ Include necessary context (year, date, etc.)
- ✅ Are easy to read and understand
- ✅ Sort correctly when needed

Use these examples as templates and adapt them to your specific business needs!
