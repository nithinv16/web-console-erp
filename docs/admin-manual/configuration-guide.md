# Configuration Guide

## Table of Contents

1. [System Settings](#system-settings)
2. [Workflow Configuration](#workflow-configuration)
3. [Custom Fields](#custom-fields)
4. [Number Sequences](#number-sequences)
5. [Email Templates](#email-templates)
6. [Notification Configuration](#notification-configuration)
7. [Integration Settings](#integration-settings)
8. [Module-Specific Configuration](#module-specific-configuration)

## System Settings

### General Settings

**Access**: Settings > General

#### Company Information

Configure basic company information:

```
Company Name: [Your Company Name]
Registration Number: [Registration #]
GST Number: [GST #]
PAN Number: [PAN #]
```

**Address Configuration:**
- Street address
- City
- State/Province
- Postal code
- Country

**Contact Information:**
- Primary phone
- Secondary phone
- Email address
- Website URL

#### Fiscal Year Configuration

**Setting Fiscal Year:**

1. Navigate to **Settings > General > Fiscal Year**
2. Set fiscal year start date (e.g., April 1)
3. Set fiscal year end date (e.g., March 31)
4. Configure period structure:
   - Monthly periods (12 periods)
   - Quarterly periods (4 periods)
   - Custom periods
5. Click **Save Configuration**

**Important**: Changing fiscal year affects financial reporting and period closing.

#### Currency Settings

**Base Currency Configuration:**

1. Navigate to **Settings > General > Currency**
2. Select base currency (e.g., INR, USD, EUR)
3. Set currency symbol
4. Configure decimal places (typically 2)
5. Set thousand separator
6. Set decimal separator

**Multi-Currency Setup:**

1. Enable multi-currency support
2. Add additional currencies
3. Configure exchange rate sources:
   - Manual entry
   - Automatic updates (API)
   - Scheduled updates
4. Set default exchange rate type

#### Date and Time Settings

**Date Format:**
- DD/MM/YYYY (Indian standard)
- MM/DD/YYYY (US standard)
- YYYY-MM-DD (ISO standard)
- Custom format

**Time Format:**
- 12-hour (AM/PM)
- 24-hour

**Timezone:**
- Select from timezone list
- Affects timestamps and scheduling
- User-specific timezone override available

#### Number Format Settings

**Number Formatting:**

```
Decimal Separator: . or ,
Thousand Separator: , or . or space
Decimal Places: 0-4
Negative Number Format: -123.45 or (123.45)
```

**Percentage Format:**
```
Decimal Places: 0-2
Symbol Position: Before or After
```

### Security Settings

**Access**: Settings > Security

#### Password Policy

Configure password requirements:

```
Minimum Length: 8-16 characters
Require Uppercase: Yes/No
Require Lowercase: Yes/No
Require Numbers: Yes/No
Require Special Characters: Yes/No
Password Expiry: 30/60/90/Never days
Password History: Remember last 5 passwords
```

#### Session Settings

```
Session Timeout: 15/30/60/120 minutes
Concurrent Sessions: 1/3/5/Unlimited
Remember Me Duration: 7/14/30 days
Idle Timeout Warning: 5 minutes before timeout
```

#### Login Security

```
Max Failed Attempts: 3/5/10
Account Lockout Duration: 15/30/60 minutes
OTP Expiry: 5/10/15 minutes
OTP Resend Delay: 30/60 seconds
```

#### IP Whitelisting

1. Navigate to **Settings > Security > IP Whitelist**
2. Click **Add IP Range**
3. Enter IP address or CIDR range
4. Add description
5. Set status (Active/Inactive)
6. Click **Save**

**Example:**
```
192.168.1.0/24 - Office Network
203.0.113.10 - VPN Gateway
```

### Backup Settings

**Access**: Settings > Backup

#### Automated Backup Configuration

**Backup Schedule:**

1. Navigate to **Settings > Backup > Schedule**
2. Enable automated backups
3. Set backup frequency:
   - Daily (recommended)
   - Weekly
   - Monthly
4. Set backup time (off-peak hours recommended)
5. Configure retention:
   - Daily backups: Keep 7 days
   - Weekly backups: Keep 4 weeks
   - Monthly backups: Keep 12 months

**Backup Scope:**

Select what to backup:
- [ ] Database (required)
- [ ] File attachments
- [ ] System configuration
- [ ] User uploads
- [ ] Audit logs

**Backup Storage:**

Configure backup destination:
- Supabase Storage (default)
- External S3-compatible storage
- Local storage (not recommended for production)

**Backup Notifications:**

- Email on successful backup
- Email on backup failure
- Slack/Teams webhook notification

## Workflow Configuration

### Approval Workflows

**Access**: Settings > Workflows

#### Creating Approval Workflow

1. Navigate to **Settings > Workflows**
2. Click **Create Workflow**
3. Configure workflow:

**Basic Information:**
```
Workflow Name: Purchase Order Approval
Description: Approval workflow for purchase orders
Module: Procurement
Document Type: Purchase Order
Status: Active
```

**Approval Rules:**

**Rule 1: Amount-Based Routing**
```
Condition: Amount < 10,000
Approver: Department Manager
Auto-approve: No
```

**Rule 2: High-Value Approval**
```
Condition: Amount >= 10,000 AND Amount < 100,000
Approver: Finance Manager
Requires: Department Manager approval
Auto-approve: No
```

**Rule 3: Executive Approval**
```
Condition: Amount >= 100,000
Approver: CEO/CFO
Requires: Finance Manager approval
Auto-approve: No
```

#### Escalation Rules

Configure automatic escalation:

```
Escalation Trigger: No action for 24 hours
Escalate To: Next level manager
Notification: Email + In-app
Max Escalations: 2
Final Action: Auto-approve / Reject / Hold
```

#### Workflow Actions

**Available Actions:**
- Approve
- Reject
- Request Changes
- Delegate
- Escalate

**Action Configuration:**
- Required comments: Yes/No
- Attachment required: Yes/No
- Reason codes: Define list
- Notification recipients

### Workflow Templates

**Pre-configured Templates:**

1. **Purchase Order Approval**
   - Amount-based routing
   - Multi-level approval
   - Escalation rules

2. **Sales Order Approval**
   - Credit limit check
   - Discount approval
   - Manager override

3. **Leave Request Approval**
   - Manager approval
   - HR notification
   - Calendar integration

4. **Expense Approval**
   - Amount thresholds
   - Policy compliance
   - Finance approval

**Using Templates:**

1. Navigate to **Settings > Workflows**
2. Click **Use Template**
3. Select template
4. Customize as needed
5. Activate workflow

## Custom Fields

### Creating Custom Fields

**Access**: Settings > Custom Fields

#### Field Configuration

1. Navigate to **Settings > Custom Fields**
2. Click **Add Custom Field**
3. Configure field:

**Basic Settings:**
```
Field Name: Customer Rating
Field Label: Customer Rating
Module: CRM
Entity: Customer
Field Type: Dropdown
```

**Field Types:**

- **Text**: Single-line text input
- **Text Area**: Multi-line text input
- **Number**: Numeric input with validation
- **Decimal**: Decimal number with precision
- **Date**: Date picker
- **DateTime**: Date and time picker
- **Dropdown**: Single selection from list
- **Multi-Select**: Multiple selections
- **Checkbox**: Boolean yes/no
- **Radio**: Single selection from options
- **File Upload**: Document attachment
- **URL**: Web address with validation
- **Email**: Email address with validation
- **Phone**: Phone number with formatting

#### Field Properties

**Validation Rules:**
```
Required: Yes/No
Unique: Yes/No
Min Length: [number]
Max Length: [number]
Min Value: [number]
Max Value: [number]
Pattern: [regex]
```

**Display Properties:**
```
Show in List: Yes/No
Show in Form: Yes/No
Show in Detail: Yes/No
Read Only: Yes/No
Default Value: [value]
Help Text: [description]
```

**Conditional Display:**
```
Show When: [field] [operator] [value]
Example: Show "Discount Reason" when "Discount %" > 10
```

### Custom Field Examples

#### Example 1: Customer Priority

```yaml
Field Name: customer_priority
Label: Priority Level
Type: Dropdown
Options:
  - High
  - Medium
  - Low
Default: Medium
Required: Yes
Show in List: Yes
```

#### Example 2: Product Certification

```yaml
Field Name: product_certification
Label: Certification Number
Type: Text
Max Length: 50
Pattern: ^CERT-[0-9]{6}$
Required: No
Help Text: "Format: CERT-123456"
```

#### Example 3: Warranty Period

```yaml
Field Name: warranty_months
Label: Warranty Period (Months)
Type: Number
Min Value: 0
Max Value: 120
Default: 12
Required: Yes
```

## Number Sequences

### Configuring Number Sequences

**Access**: Settings > Number Sequences

#### Creating Number Sequence

1. Navigate to **Settings > Number Sequences**
2. Click **Add Number Sequence**
3. Configure sequence:

**Basic Configuration:**
```
Sequence Name: Sales Order Number
Code: SO
Module: Sales
Document Type: Sales Order
Status: Active
```

**Format Configuration:**
```
Prefix: SO-
Suffix: (none)
Separator: -
Number Length: 6 (padded with zeros)
Starting Number: 1
Current Number: 1
Increment: 1
```

**Example Output:**
```
SO-000001
SO-000002
SO-000003
```

#### Advanced Formatting

**Date-Based Sequences:**

```
Format: {PREFIX}-{YYYY}{MM}-{NUMBER}
Example: INV-202411-000001
```

**Company-Based Sequences:**

```
Format: {COMPANY_CODE}-{PREFIX}-{NUMBER}
Example: ACME-PO-000001
```

**Warehouse-Based Sequences:**

```
Format: {PREFIX}-{WAREHOUSE_CODE}-{NUMBER}
Example: GRN-WH01-000001
```

#### Reset Options

**Reset Frequency:**
- Never (continuous sequence)
- Daily
- Monthly
- Quarterly
- Yearly
- Fiscal Year

**Reset Configuration:**
```
Reset Frequency: Yearly
Reset On: January 1
Reset To: 1
Preserve History: Yes
```

### Number Sequence Examples

#### Purchase Order Numbers

```yaml
Code: PO
Prefix: PO-
Format: PO-{YYYY}-{NUMBER}
Number Length: 5
Starting Number: 1
Reset: Yearly
Example: PO-2025-00001
```

#### Invoice Numbers

```yaml
Code: INV
Prefix: INV-
Format: INV-{YYYY}{MM}-{NUMBER}
Number Length: 6
Starting Number: 1
Reset: Monthly
Example: INV-202411-000001
```

#### Employee IDs

```yaml
Code: EMP
Prefix: EMP-
Format: EMP-{NUMBER}
Number Length: 4
Starting Number: 1001
Reset: Never
Example: EMP-1001
```

## Email Templates

### Managing Email Templates

**Access**: Settings > Email Templates

#### Creating Email Template

1. Navigate to **Settings > Email Templates**
2. Click **Create Template**
3. Configure template:

**Template Information:**
```
Template Name: Purchase Order Confirmation
Template Code: PO_CONFIRMATION
Category: Procurement
Language: English
Status: Active
```

**Email Configuration:**
```
Subject: Purchase Order #{po_number} Confirmation
From Name: {company_name}
From Email: noreply@dukaon.com
Reply To: procurement@dukaon.com
CC: (optional)
BCC: (optional)
```

**Email Body:**

Use HTML editor with merge fields:

```html
<p>Dear {supplier_name},</p>

<p>This is to confirm that we have issued Purchase Order <strong>#{po_number}</strong> dated {po_date}.</p>

<h3>Order Details:</h3>
<table>
  <tr>
    <td>PO Number:</td>
    <td>{po_number}</td>
  </tr>
  <tr>
    <td>Order Date:</td>
    <td>{po_date}</td>
  </tr>
  <tr>
    <td>Expected Delivery:</td>
    <td>{expected_delivery_date}</td>
  </tr>
  <tr>
    <td>Total Amount:</td>
    <td>{total_amount}</td>
  </tr>
</table>

<h3>Items:</h3>
{items_table}

<p>Please confirm receipt of this order.</p>

<p>Best regards,<br>
{company_name}<br>
{company_address}</p>
```

#### Available Merge Fields

**Common Fields:**
- `{company_name}` - Company name
- `{company_address}` - Company address
- `{company_phone}` - Company phone
- `{company_email}` - Company email
- `{user_name}` - Current user name
- `{user_email}` - Current user email
- `{current_date}` - Current date
- `{current_time}` - Current time

**Document-Specific Fields:**
- `{document_number}` - Document number
- `{document_date}` - Document date
- `{total_amount}` - Total amount
- `{status}` - Document status
- `{items_table}` - Line items table
- `{notes}` - Document notes

**Customer/Supplier Fields:**
- `{customer_name}` / `{supplier_name}`
- `{customer_email}` / `{supplier_email}`
- `{customer_phone}` / `{supplier_phone}`
- `{customer_address}` / `{supplier_address}`

### Email Template Examples

#### Sales Order Confirmation

```html
Subject: Order Confirmation - {so_number}

Dear {customer_name},

Thank you for your order! We're pleased to confirm your order #{so_number}.

Order Summary:
- Order Number: {so_number}
- Order Date: {order_date}
- Expected Delivery: {delivery_date}
- Total Amount: {total_amount}

{items_table}

You can track your order status at: {tracking_url}

Thank you for your business!

{company_name}
```

#### Payment Reminder

```html
Subject: Payment Reminder - Invoice {invoice_number}

Dear {customer_name},

This is a friendly reminder that Invoice {invoice_number} dated {invoice_date} is due for payment.

Invoice Details:
- Invoice Number: {invoice_number}
- Invoice Date: {invoice_date}
- Due Date: {due_date}
- Amount Due: {balance_amount}

Please process the payment at your earliest convenience.

If you have already made the payment, please disregard this reminder.

{company_name}
Accounts Receivable
```

## Notification Configuration

### Setting Up Notifications

**Access**: Settings > Notifications

#### Notification Types

**System Notifications:**
- User login/logout
- Password changes
- Security alerts
- System errors
- Backup status

**Business Notifications:**
- Order confirmations
- Approval requests
- Payment reminders
- Stock alerts
- Task assignments

**Workflow Notifications:**
- Approval pending
- Approval granted/rejected
- Escalation alerts
- SLA breaches

#### Notification Channels

**In-App Notifications:**
```
Enabled: Yes
Show Badge: Yes
Sound: Yes
Desktop Notifications: Yes
Retention: 30 days
```

**Email Notifications:**
```
Enabled: Yes
Batch Notifications: Yes
Batch Interval: 1 hour
Digest Format: Summary / Detailed
Unsubscribe Option: Yes
```

**SMS Notifications:**
```
Enabled: Yes (requires SMS gateway)
Priority Only: Yes
Character Limit: 160
Cost Alert: Yes
```

**Push Notifications:**
```
Enabled: Yes
Mobile Only: Yes
Priority Levels: High / Normal / Low
Quiet Hours: 22:00 - 08:00
```

#### Notification Rules

**Creating Notification Rule:**

1. Navigate to **Settings > Notifications > Rules**
2. Click **Create Rule**
3. Configure rule:

```yaml
Rule Name: Low Stock Alert
Trigger: Inventory Level
Condition: Available Quantity <= Reorder Point
Recipients:
  - Inventory Manager
  - Warehouse Manager
Channels:
  - Email
  - In-App
Priority: High
Frequency: Once per day
```

#### User Notification Preferences

Users can customize their notification preferences:

**Access**: Profile > Notification Preferences

```
Email Notifications:
  ☑ Order confirmations
  ☑ Approval requests
  ☐ Marketing updates
  ☑ System alerts

In-App Notifications:
  ☑ All notifications
  
Push Notifications:
  ☑ High priority only
  
Quiet Hours: 20:00 - 08:00
```

## Integration Settings

### API Configuration

**Access**: Settings > Integrations > API

#### API Key Management

**Creating API Key:**

1. Navigate to **Settings > Integrations > API Keys**
2. Click **Generate API Key**
3. Configure key:

```
Key Name: Mobile App Integration
Description: API key for mobile application
Permissions:
  ☑ Read Products
  ☑ Read Inventory
  ☑ Create Orders
  ☐ Delete Orders
Rate Limit: 1000 requests/hour
IP Whitelist: (optional)
Expiry Date: (optional)
Status: Active
```

4. Copy and securely store the generated key

**API Key Format:**
```
STRIPE_TEST_KEY_PLACEHOLDER
```

#### Rate Limiting

**Global Rate Limits:**
```
Requests per minute: 60
Requests per hour: 1000
Requests per day: 10000
Burst allowance: 10
```

**Per-Endpoint Limits:**
```
GET /api/v1/products: 100/min
POST /api/v1/orders: 20/min
GET /api/v1/reports: 10/min
```

### Webhook Configuration

**Access**: Settings > Integrations > Webhooks

#### Creating Webhook

1. Navigate to **Settings > Integrations > Webhooks**
2. Click **Add Webhook**
3. Configure webhook:

```yaml
Webhook Name: Order Notification
URL: https://example.com/webhooks/orders
Method: POST
Events:
  - order.created
  - order.confirmed
  - order.shipped
Headers:
  Authorization: Bearer {token}
  Content-Type: application/json
Retry Policy:
  Max Retries: 3
  Retry Interval: 5 minutes
  Backoff: Exponential
Timeout: 30 seconds
Status: Active
```

#### Webhook Events

**Available Events:**

**Orders:**
- `order.created`
- `order.updated`
- `order.confirmed`
- `order.cancelled`
- `order.shipped`
- `order.delivered`

**Inventory:**
- `inventory.low_stock`
- `inventory.adjusted`
- `inventory.transferred`

**Payments:**
- `payment.received`
- `payment.failed`
- `invoice.overdue`

**Users:**
- `user.created`
- `user.updated`
- `user.deactivated`

### Payment Gateway Integration

**Access**: Settings > Integrations > Payment Gateways

#### Razorpay Configuration

```yaml
Gateway: Razorpay
Status: Active
Mode: Live / Test
API Key: rzp_live_xxxxxxxxxxxxx
API Secret: [encrypted]
Webhook Secret: [encrypted]
Supported Methods:
  - Credit Card
  - Debit Card
  - UPI
  - Net Banking
  - Wallets
Auto Capture: Yes
Currency: INR
```

#### Stripe Configuration

```yaml
Gateway: Stripe
Status: Active
Mode: Live / Test
Publishable Key: pk_live_xxxxxxxxxxxxx
Secret Key: [encrypted]
Webhook Secret: [encrypted]
Supported Methods:
  - Credit Card
  - Debit Card
Currency: USD, EUR, GBP
```

### Shipping Integration

**Access**: Settings > Integrations > Shipping

#### Delhivery Configuration

```yaml
Provider: Delhivery
Status: Active
API Token: [encrypted]
Warehouse ID: WH001
Services:
  - Surface
  - Express
  - Same Day
Auto-generate AWB: Yes
Track Shipments: Yes
Webhook URL: https://api.dukaon.com/webhooks/delhivery
```

## Module-Specific Configuration

### Inventory Configuration

**Access**: Settings > Inventory

```yaml
Default Warehouse: Main Warehouse
Negative Stock: Not Allowed
Stock Valuation Method: FIFO
Batch Tracking: Enabled
Serial Tracking: Enabled
Expiry Tracking: Enabled
Reorder Alerts: Enabled
Cycle Count Frequency: Monthly
```

### Sales Configuration

**Access**: Settings > Sales

```yaml
Default Payment Terms: Net 30
Credit Limit Check: Enabled
Auto-reserve Stock: Yes
Quotation Validity: 30 days
Order Confirmation: Manual
Invoice Generation: Automatic on shipment
Discount Approval Required: > 10%
```

### Purchase Configuration

**Access**: Settings > Procurement

```yaml
PO Approval Required: > 10,000
Auto-create GRN: No
Quality Check Required: Yes
Three-way Matching: Enabled
Supplier Rating: Enabled
Lead Time Tracking: Enabled
```

### Finance Configuration

**Access**: Settings > Finance

```yaml
Fiscal Year Start: April 1
Base Currency: INR
Multi-Currency: Enabled
Tax System: GST
Auto-post Entries: Yes
Period Locking: Enabled
Bank Reconciliation: Manual
```

## Best Practices

### Configuration Management

1. **Document Changes**: Keep a log of all configuration changes
2. **Test First**: Test configuration changes in staging environment
3. **Backup Before Changes**: Create backup before major configuration changes
4. **Version Control**: Maintain configuration versions
5. **Review Regularly**: Review and update configurations quarterly

### Security Considerations

1. **Least Privilege**: Grant minimum necessary permissions
2. **Regular Audits**: Audit configurations monthly
3. **Secure Credentials**: Use encrypted storage for API keys
4. **IP Restrictions**: Implement IP whitelisting where possible
5. **Monitor Access**: Log all configuration changes

### Performance Optimization

1. **Cache Settings**: Configure appropriate cache TTL
2. **Batch Processing**: Use batch operations for bulk updates
3. **Async Operations**: Configure async processing for heavy tasks
4. **Rate Limiting**: Set appropriate rate limits
5. **Resource Monitoring**: Monitor resource usage

---

**Document Version**: 1.0.0  
**Last Updated**: November 9, 2025  
**Next Review**: February 9, 2026
