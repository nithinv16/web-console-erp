# Common Workflows

This guide documents the most common business workflows in DukaaOn ERP.

## Table of Contents

1. [Procure-to-Pay Workflow](#procure-to-pay-workflow)
2. [Order-to-Cash Workflow](#order-to-cash-workflow)
3. [Manufacturing Workflow](#manufacturing-workflow)
4. [Inventory Management Workflow](#inventory-management-workflow)
5. [Employee Onboarding Workflow](#employee-onboarding-workflow)
6. [Month-End Closing Workflow](#month-end-closing-workflow)

---

## Procure-to-Pay Workflow

Complete workflow from identifying need to paying supplier.

### Step 1: Identify Need

**Trigger:** Low stock alert or manual requirement

1. Go to **Inventory > Reorder Management**
2. Review items below reorder point
3. Note required quantities

### Step 2: Create Purchase Requisition

1. Go to **Procurement > Purchase Orders**
2. Click **Create Purchase Order**
3. Select **Supplier**
4. Select **Warehouse** for delivery
5. Add products and quantities
6. Enter expected delivery date
7. Add notes if needed
8. Click **Save as Draft**

### Step 3: Get Approval (if required)

**If PO amount exceeds approval threshold:**

1. Click **Submit for Approval**
2. System routes to appropriate approver
3. Approver receives notification
4. Approver reviews and approves/rejects
5. Requester receives notification of decision

### Step 4: Send to Supplier

1. Open approved PO
2. Click **Send to Supplier**
3. System generates PDF and sends email
4. PO status changes to "Sent"

### Step 5: Receive Goods

**When goods arrive:**

1. Go to **Procurement > Goods Receipt**
2. Select the PO
3. Scan barcodes or enter quantities received
4. For each item:
   - Enter batch number (if applicable)
   - Enter serial numbers (if applicable)
   - Enter expiry date (if applicable)
5. Perform quality check
6. Click **Complete Receipt**
7. System updates inventory automatically

### Step 6: Record Invoice

1. Go to **Finance > Accounts Payable**
2. Click **Record Supplier Invoice**
3. Link to PO
4. Verify amounts
5. Enter invoice number and date
6. Click **Save**

### Step 7: Make Payment

1. Go to **Finance > Accounts Payable**
2. Select invoice
3. Click **Record Payment**
4. Enter payment details:
   - Payment date
   - Payment method
   - Reference number
5. Click **Save**
6. System updates supplier balance

---

## Order-to-Cash Workflow

Complete workflow from customer inquiry to payment receipt.

### Step 1: Create Quotation

**When customer inquires:**

1. Go to **Sales > Quotations**
2. Click **Create Quotation**
3. Select **Customer**
4. Add products and quantities
5. System applies pricing rules automatically
6. Apply additional discounts if authorized
7. Set validity period
8. Add terms and conditions
9. Click **Save**

### Step 2: Send Quotation

1. Open quotation
2. Click **Preview** to review
3. Click **Send to Customer**
4. System generates PDF and sends email
5. Quotation status changes to "Sent"

### Step 3: Convert to Sales Order

**When customer accepts:**

1. Open quotation
2. Click **Convert to Sales Order**
3. System creates SO with same details
4. Verify delivery date
5. Click **Confirm Order**
6. System checks inventory and reserves stock

### Step 4: Pick Items

1. Go to **Sales > Order Fulfillment**
2. Select order
3. Click **Generate Picking List**
4. Warehouse staff picks items:
   - Scan barcodes to verify
   - Follow FEFO for expiry items
   - Verify quantities
5. Click **Complete Picking**

### Step 5: Pack Items

1. Select picked order
2. Click **Generate Packing Slip**
3. Pack items according to packing slip
4. Verify all items included
5. Click **Complete Packing**

### Step 6: Ship Items

1. Select packed order
2. Click **Create Shipment**
3. Enter shipping details:
   - Carrier
   - Tracking number
   - Shipping date
4. Generate delivery note
5. Click **Complete Shipment**
6. System updates inventory

### Step 7: Generate Invoice

1. System auto-generates invoice on shipment
2. Or manually: **Finance > Invoices > Create Invoice**
3. Link to sales order
4. Verify amounts
5. Click **Send to Customer**

### Step 8: Receive Payment

1. Go to **Finance > Accounts Receivable**
2. Select invoice
3. Click **Record Payment**
4. Enter payment details:
   - Payment date
   - Payment method
   - Reference number
5. Click **Save**
6. System updates customer balance

---

## Manufacturing Workflow

Complete workflow from production planning to finished goods.

### Step 1: Create Bill of Materials

**One-time setup per product:**

1. Go to **Manufacturing > BOM**
2. Click **Create BOM**
3. Select finished product
4. Add raw materials:
   - Component product
   - Quantity required
   - Scrap percentage
5. Add operations (optional)
6. Click **Save and Activate**

### Step 2: Create Production Order

1. Go to **Manufacturing > Production Orders**
2. Click **Create Production Order**
3. Select product to manufacture
4. Select BOM version
5. Enter quantity to produce
6. Select warehouse
7. Set start and end dates
8. Click **Save**

### Step 3: Check Material Availability

1. System automatically checks raw material availability
2. If insufficient:
   - System shows shortage
   - Create purchase requisitions
   - Wait for materials
3. If sufficient:
   - Click **Schedule Production**

### Step 4: Start Production

1. Open scheduled production order
2. Click **Start Production**
3. System reserves raw materials
4. Status changes to "In Progress"

### Step 5: Record Work Progress

**On shop floor:**

1. Go to **Manufacturing > Work Orders**
2. Select work order
3. Record:
   - Material consumption
   - Labor hours
   - Machine time
   - Scrap/waste
4. Update progress percentage
5. Click **Save Progress**

### Step 6: Quality Check

1. When production complete
2. Go to **Manufacturing > Quality Checks**
3. Create quality check
4. Perform inspections per checklist
5. Record:
   - Pass/Fail status
   - Defects found
   - Notes
6. Click **Complete Check**

### Step 7: Complete Production

**If quality check passes:**

1. Open production order
2. Click **Complete Production**
3. Verify:
   - Quantity produced
   - Material consumed
   - Scrap recorded
4. Click **Confirm Completion**
5. System:
   - Adds finished goods to inventory
   - Consumes raw materials
   - Calculates production cost

---

## Inventory Management Workflow

### Daily Stock Monitoring

**Every morning:**

1. Go to **Inventory > Dashboard**
2. Review:
   - Low stock alerts
   - Expiring items (next 30 days)
   - Negative stock (if any)
   - Stock movements (yesterday)
3. Take action on alerts

### Stock Adjustment

**When physical count differs:**

1. Go to **Inventory > Stock Adjustment**
2. Click **Create Adjustment**
3. Select warehouse and product
4. Enter:
   - Current system quantity
   - Actual physical quantity
   - Adjustment quantity (auto-calculated)
   - Reason code
   - Notes
5. Attach photos if needed
6. Click **Submit**
7. Get approval if above threshold

### Stock Transfer

**Moving stock between warehouses:**

1. Go to **Inventory > Stock Transfer**
2. Click **Create Transfer**
3. Select:
   - From warehouse
   - To warehouse
   - Products and quantities
4. Click **Initiate Transfer**
5. At source warehouse:
   - Pick items
   - Scan barcodes
   - Click **Dispatch**
6. At destination warehouse:
   - Receive items
   - Scan barcodes
   - Click **Complete Receipt**

### Cycle Counting

**Regular inventory verification:**

1. Go to **Inventory > Cycle Count**
2. Click **Create Count**
3. Select:
   - Warehouse
   - Count method (ABC, Random, Full)
   - Products to count
4. Assign to counter
5. Counter performs physical count:
   - Scan or enter quantities
   - Record batch/serial numbers
6. System compares with book quantity
7. Review variances
8. Approve adjustments

---

## Employee Onboarding Workflow

### Step 1: Create Employee Record

1. Go to **HR > Employees**
2. Click **Add Employee**
3. Enter personal details:
   - Name, contact, address
   - Date of birth
   - Emergency contact
4. Enter employment details:
   - Employee code
   - Department
   - Position
   - Hire date
   - Salary
5. Upload documents:
   - Resume
   - ID proof
   - Address proof
   - Certificates
6. Click **Save**

### Step 2: Create User Account

1. Go to **Settings > Users**
2. Click **Add User**
3. Link to employee record
4. Enter:
   - Email
   - Phone number
5. Assign role
6. Set permissions
7. Click **Save**
8. System sends welcome email with OTP

### Step 3: Configure Leave Balance

1. Go to **HR > Leave Management**
2. Select employee
3. Click **Configure Leave Balance**
4. Set balance for each leave type:
   - Casual leave
   - Sick leave
   - Earned leave
5. Click **Save**

### Step 4: Enroll in Payroll

1. Go to **HR > Payroll**
2. Select employee
3. Click **Configure Salary**
4. Enter salary components:
   - Basic salary
   - Allowances (HRA, DA, etc.)
   - Deductions (PF, ESI, TDS)
5. Click **Save**

### Step 5: Assign Assets (if applicable)

1. Go to **Settings > Asset Management**
2. Click **Assign Asset**
3. Select employee
4. Select assets (laptop, phone, etc.)
5. Record serial numbers
6. Click **Assign**

---

## Month-End Closing Workflow

### Week Before Month-End

**Day -7 to -5:**

1. **Reconcile Bank Accounts**
   - Go to **Finance > Bank Reconciliation**
   - Import bank statements
   - Match transactions
   - Resolve discrepancies

2. **Review Pending Invoices**
   - Go to **Finance > Accounts Receivable**
   - Follow up on overdue invoices
   - Record payments received

3. **Process Supplier Payments**
   - Go to **Finance > Accounts Payable**
   - Review due invoices
   - Schedule payments

### Last Week of Month

**Day -3 to -1:**

1. **Complete All Transactions**
   - Ensure all sales orders invoiced
   - Record all purchase invoices
   - Complete all stock movements

2. **Review Inventory**
   - Verify stock levels
   - Complete pending adjustments
   - Resolve negative stock

3. **Process Payroll**
   - Go to **HR > Payroll**
   - Generate payroll for the month
   - Review and approve
   - Process payments

### Month-End Day

**Last day of month:**

1. **Generate Financial Reports**
   - Go to **Finance > Reports**
   - Generate:
     - Profit & Loss Statement
     - Balance Sheet
     - Cash Flow Statement
   - Review for accuracy

2. **Record Accruals**
   - Go to **Finance > Journal Entries**
   - Record accrued expenses
   - Record accrued income
   - Record depreciation

3. **Review and Adjust**
   - Review all accounts
   - Make necessary adjustments
   - Verify account balances

### First Week of New Month

**Day +1 to +5:**

1. **Close Previous Period**
   - Go to **Finance > Period Closing**
   - Select previous month
   - Click **Close Period**
   - System locks all transactions

2. **Generate Tax Reports**
   - Go to **Finance > Tax Management**
   - Generate GST reports (GSTR-1, GSTR-3B)
   - Review and file

3. **Distribute Reports**
   - Email financial reports to management
   - Archive reports
   - Update dashboards

---

## Tips for Efficient Workflows

### Use Keyboard Shortcuts
- `Ctrl + S` - Save
- `Ctrl + N` - New record
- `Ctrl + F` - Search
- `Ctrl + P` - Print
- `Esc` - Cancel/Close

### Leverage Automation
- Set up automatic reorder points
- Configure approval workflows
- Schedule recurring reports
- Enable automatic notifications

### Maintain Data Quality
- Use consistent naming conventions
- Enter complete information
- Attach supporting documents
- Add meaningful notes

### Monitor Progress
- Check dashboards daily
- Review pending approvals
- Follow up on overdue items
- Track KPIs regularly

---

**Need help with a specific workflow?** Contact your system administrator or check the module-specific guides.
