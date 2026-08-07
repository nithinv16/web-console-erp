# Frequently Asked Questions (FAQ)

## General Questions

### What is DukaaOn ERP?

DukaaOn ERP is a comprehensive Enterprise Resource Planning system designed for wholesalers, manufacturers, and distributors. It integrates all business processes including inventory, procurement, sales, finance, manufacturing, HR, and CRM into a single platform.

### What browsers are supported?

DukaaOn ERP works best on:
- Google Chrome (recommended)
- Mozilla Firefox
- Microsoft Edge
- Safari (macOS and iOS)

We recommend using the latest version of your browser for the best experience.

### Can I use DukaaOn ERP on mobile devices?

Yes! DukaaOn ERP is fully responsive and works on mobile devices. You can also install it as a Progressive Web App (PWA) for an app-like experience with offline capabilities.

### Is my data secure?

Yes. DukaaOn ERP implements enterprise-grade security:
- All data is encrypted in transit (HTTPS/TLS)
- Sensitive data is encrypted at rest
- Role-based access control (RBAC)
- Complete audit trails
- Regular automated backups
- Compliance with data protection regulations

---

## Login & Access

### I forgot my password. How do I reset it?

DukaaOn ERP uses OTP-based authentication. You don't need a password. Simply:
1. Enter your registered phone number
2. Click "Send OTP"
3. Enter the OTP you receive
4. You're logged in!

### I'm not receiving the OTP. What should I do?

If you're not receiving OTP:
1. Check your phone signal
2. Wait 2-3 minutes (SMS can be delayed)
3. Check if your number is correct
4. Try "Resend OTP"
5. Contact your system administrator if issue persists

### How long does my session last?

Your session remains active for 8 hours of inactivity by default. You can configure this in **Settings > Session Security**.

### Can I use the system from multiple devices?

Yes, you can log in from multiple devices. However, concurrent sessions from the same account may be limited based on your company's security policy.

---

## Inventory Management

### How do I add a new product?

1. Go to **Inventory > Products**
2. Click **Add Product**
3. Fill in required fields (SKU, name, prices)
4. Select tracking method if needed
5. Click **Save**

See [Product Management Guide](./modules/03-product-management.md) for details.

### What's the difference between batch, serial, and expiry tracking?

- **Batch Tracking**: Track groups of products with the same batch number (e.g., production batch)
- **Serial Tracking**: Track individual items with unique serial numbers (e.g., electronics)
- **Expiry Tracking**: Track products with expiration dates (e.g., food, medicines)

You can enable one or more tracking methods per product.

### Why is my stock showing negative?

Negative stock can occur when:
- Sales orders are fulfilled without sufficient stock
- Stock adjustments are not recorded
- Inventory transactions are backdated

To fix:
1. Go to **Inventory > Stock Adjustment**
2. Adjust the stock to correct quantity
3. Add notes explaining the discrepancy

### How do I transfer stock between warehouses?

1. Go to **Inventory > Stock Transfer**
2. Click **Create Transfer**
3. Select source and destination warehouses
4. Add products and quantities
5. Click **Initiate Transfer**
6. Complete dispatch and receipt steps

See [Inventory Tracking Guide](./modules/04-inventory-tracking.md) for details.

### What is a reorder point?

A reorder point is the stock level at which you should reorder the product. When stock falls below this level, the system generates an alert. Set it based on:
- Lead time from supplier
- Average daily usage
- Safety stock buffer

Formula: `Reorder Point = (Average Daily Usage × Lead Time) + Safety Stock`

---

## Purchase Orders

### How do I create a purchase order?

1. Go to **Procurement > Purchase Orders**
2. Click **Create Purchase Order**
3. Select supplier and warehouse
4. Add products and quantities
5. Review totals
6. Save or submit for approval

See [Purchase Orders Guide](./modules/10-purchase-orders.md) for details.

### Do all purchase orders need approval?

It depends on your company's approval workflow configuration. Typically:
- POs below a threshold can be auto-approved
- POs above threshold require manager approval
- Very high-value POs may require multiple approvals

Check with your system administrator for your company's policy.

### Can I receive a purchase order partially?

Yes! When goods arrive:
1. Go to **Procurement > Goods Receipt**
2. Select the PO
3. Enter quantities received (can be less than ordered)
4. Complete receipt
5. The PO status will show "Partial" until fully received

### How do I cancel a purchase order?

1. Open the purchase order
2. Click **Cancel**
3. Enter cancellation reason
4. Click **Confirm Cancellation**

Note: You can only cancel POs that haven't been received. For partially received POs, you can close them instead.

---

## Sales Orders

### How do I create a quotation?

1. Go to **Sales > Quotations**
2. Click **Create Quotation**
3. Select customer
4. Add products and quantities
5. Apply discounts if authorized
6. Set validity period
7. Click **Save**

See [Quotation Management Guide](./modules/14-quotation-management.md) for details.

### How do I convert a quotation to a sales order?

1. Open the approved quotation
2. Click **Convert to Sales Order**
3. System creates SO with same details
4. Verify and confirm

### What happens when I confirm a sales order?

When you confirm a sales order:
1. System checks inventory availability
2. Stock is reserved for the order
3. Available quantity is reduced
4. Order status changes to "Confirmed"
5. Picking list can be generated

### Can I edit a confirmed sales order?

Limited editing is allowed on confirmed orders:
- ✅ You can add notes
- ✅ You can change delivery date
- ❌ You cannot change products or quantities
- ❌ You cannot change customer

To make major changes, cancel and create a new order.

### How do I apply discounts?

Discounts can be applied at:
- **Line level**: Discount on individual products
- **Order level**: Discount on entire order

Discount authorization depends on your role:
- Sales reps: Up to 5%
- Sales managers: Up to 15%
- Directors: Unlimited

Check your permissions with your administrator.

---

## Financial Management

### How do I record a journal entry?

1. Go to **Finance > Journal Entries**
2. Click **Create Journal Entry**
3. Enter entry date and description
4. Add debit and credit lines
5. Ensure debits = credits
6. Click **Save** (draft) or **Post**

See [Journal Entries Guide](./modules/22-journal-entries.md) for details.

### Can I edit a posted journal entry?

No. Posted journal entries cannot be edited to maintain audit integrity. To correct:
1. Create a reversal entry
2. Create a new correct entry

### How do I generate financial reports?

1. Go to **Finance > Reports**
2. Select report type:
   - Profit & Loss
   - Balance Sheet
   - Cash Flow
3. Set date range
4. Apply filters if needed
5. Click **Generate Report**
6. Export to PDF or Excel

### What is period closing?

Period closing locks all transactions for a specific period (usually a month) to prevent changes. This ensures:
- Financial reports remain accurate
- Audit trail is maintained
- Compliance requirements are met

Once closed, transactions cannot be added or modified for that period.

### How do I reconcile bank statements?

1. Go to **Finance > Bank Reconciliation**
2. Select bank account
3. Import bank statement (CSV/Excel)
4. System auto-matches transactions
5. Manually match remaining items
6. Resolve discrepancies
7. Complete reconciliation

See [Bank Reconciliation Guide](./modules/27-bank-reconciliation.md) for details.

---

## Manufacturing

### What is a Bill of Materials (BOM)?

A BOM is a recipe that defines:
- Finished product
- Raw materials required
- Quantities of each material
- Production operations
- Scrap percentages

It's used to plan production and calculate costs.

### How do I create a production order?

1. Go to **Manufacturing > Production Orders**
2. Click **Create Production Order**
3. Select product and BOM
4. Enter quantity to produce
5. Select warehouse
6. Set dates
7. Click **Save**

System checks material availability automatically.

### What if I don't have enough raw materials?

If raw materials are insufficient:
1. System shows shortage
2. You can:
   - Create purchase requisitions
   - Use alternative materials (if configured)
   - Reduce production quantity
   - Wait for materials to arrive

### How do I record production completion?

1. Open the production order
2. Click **Complete Production**
3. Verify:
   - Quantity produced
   - Materials consumed
   - Scrap/waste
4. Click **Confirm**

System automatically:
- Adds finished goods to inventory
- Consumes raw materials
- Calculates production cost

---

## Human Resources

### How do I apply for leave?

1. Go to **HR > Leave Management**
2. Click **Apply for Leave**
3. Select leave type
4. Enter start and end dates
5. Add reason
6. Click **Submit**

Your manager will receive a notification to approve.

### How do I view my payslip?

1. Go to **HR > Payroll**
2. Click **My Payslips**
3. Select month
4. View or download payslip

### How do I mark attendance?

**If using manual entry:**
1. Go to **HR > Attendance**
2. Click **Mark Attendance**
3. Select date
4. Click **Clock In** (morning) and **Clock Out** (evening)

**If using biometric/automated system:**
- Attendance is recorded automatically
- View your attendance in **HR > Attendance > My Attendance**

---

## Reports & Analytics

### How do I create a custom report?

1. Go to **Reports > Custom Report Builder**
2. Click **Create Report**
3. Select data source
4. Choose fields to include
5. Add filters and grouping
6. Select chart type
7. Click **Save**

See [Custom Report Builder Guide](./modules/43-custom-report-builder.md) for details.

### Can I schedule reports to be emailed?

Yes!
1. Open any report
2. Click **Schedule**
3. Set frequency (daily/weekly/monthly)
4. Add email recipients
5. Click **Save Schedule**

Reports will be automatically generated and emailed.

### How do I export data?

Most screens have an **Export** button. You can export to:
- PDF (formatted reports)
- Excel (data with formatting)
- CSV (raw data for analysis)

---

## Mobile & Offline

### How do I install the mobile app?

DukaaOn ERP is a Progressive Web App (PWA):

**On Mobile:**
1. Open in browser
2. Tap browser menu
3. Select "Add to Home Screen"
4. Confirm

**On Desktop:**
1. Look for install icon in address bar
2. Click "Install"

### Does the app work offline?

Yes, with limitations:
- ✅ View cached data
- ✅ Create/edit records (saved locally)
- ❌ Cannot access uncached data
- ❌ Cannot generate reports

Changes sync automatically when connection is restored.

### How do I scan barcodes?

1. Navigate to any screen with barcode scanning
2. Click **Scan Barcode** button
3. Allow camera access
4. Point camera at barcode
5. System automatically detects and processes

Supported on mobile devices and desktop with webcam.

---

## Troubleshooting

### The page is loading slowly. What can I do?

Try these steps:
1. Check your internet connection
2. Clear browser cache
3. Close unnecessary browser tabs
4. Try a different browser
5. Contact your system administrator if issue persists

### I'm getting an error message. What should I do?

1. Note the error message
2. Take a screenshot
3. Try refreshing the page
4. If error persists:
   - Check if you have the required permissions
   - Verify your data is correct
   - Contact your system administrator with the error details

### My changes are not saving. Why?

Common reasons:
- Required fields are missing (marked with *)
- Data validation failed (check error messages)
- You don't have permission to save
- Session expired (try logging in again)
- Network connection lost

### I can't find a feature. Where is it?

1. Use the search function (Ctrl + K)
2. Check if you have permission to access it
3. Check the navigation menu
4. Refer to this user manual
5. Contact your system administrator

---

## System Configuration

### How do I change my language preference?

1. Click your profile (top right)
2. Select **Preferences**
3. Choose language from dropdown
4. Click **Save**

Supported languages: English, Hindi, Spanish, French, Arabic, Chinese

### How do I change date/number format?

1. Go to **Settings > System Settings**
2. Select **Regional Settings**
3. Choose:
   - Date format
   - Number format
   - Currency format
   - Timezone
4. Click **Save**

### Can I customize the system?

Yes, administrators can customize:
- Custom fields on forms
- Approval workflows
- Number sequences
- Email templates
- Notification rules
- Report layouts

Contact your system administrator for customization requests.

---

## Getting More Help

### Where can I find video tutorials?

Check the [Video Tutorials](./video-tutorials.md) section for step-by-step video guides.

### Is there training available?

Yes! Contact your system administrator or email training@dukaon.com for:
- Live training sessions
- Recorded webinars
- One-on-one coaching
- Custom training for your team

### How do I report a bug?

If you find a bug:
1. Note what you were doing
2. Take screenshots
3. Note any error messages
4. Email support@dukaon.com with details

### How do I request a new feature?

We welcome feature requests!
1. Email features@dukaon.com
2. Describe the feature
3. Explain how it would help your business
4. Our product team will review and respond

---

## Contact Support

**Email:** support@dukaon.com  
**Phone:** +91-XXXX-XXXXXX  
**Hours:** Monday-Friday, 9 AM - 6 PM IST  
**Response Time:** Within 24 hours

For urgent issues, contact your system administrator.

---

**Can't find your question?** Check the [Troubleshooting Guide](./troubleshooting.md) or contact support.
