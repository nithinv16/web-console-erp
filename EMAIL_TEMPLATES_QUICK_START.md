# Email Templates - Quick Start Guide

## Overview

The Email Template Management system allows you to create, manage, and version email templates with merge fields for automated communications throughout the ERP system.

## Features

- **Template Editor**: Create and edit email templates with HTML and plain text versions
- **Merge Fields**: Use `{{variable_name}}` syntax for dynamic content
- **Versioning**: Automatic version history with ability to restore previous versions
- **Categories**: Organize templates by category (Sales, Finance, Procurement, etc.)
- **Preview**: Preview templates with sample data before sending
- **Default Templates**: System-provided templates for common scenarios
- **Duplicate**: Clone existing templates to create new ones quickly

## Quick Start

### 1. Access Email Templates

Navigate to **Settings > Email Templates** in the ERP system.

### 2. Create a New Template

1. Click **Create Template** button
2. Fill in basic information:
   - **Template Code**: Unique identifier (e.g., `order_confirmation`)
   - **Template Name**: Display name (e.g., `Order Confirmation`)
   - **Category**: Select from available categories
   - **Description**: Brief description of the template's purpose

3. Add content:
   - **Subject**: Email subject line with merge fields
   - **HTML Body**: Rich HTML content for the email
   - **Plain Text Body**: Optional plain text version

4. Use merge fields:
   ```
   {{customer_name}}
   {{order_number}}
   {{total_amount}}
   ```

5. Click **Save Template**

### 3. Use Merge Fields

Merge fields are placeholders that get replaced with actual data when the email is sent.

**Syntax**: `{{variable_name}}`

**Common Merge Fields**:
- `{{customer_name}}` - Customer's name
- `{{company_name}}` - Your company name
- `{{order_number}}` - Order reference number
- `{{invoice_number}}` - Invoice reference number
- `{{total_amount}}` - Transaction amount
- `{{order_date}}` - Order date
- `{{due_date}}` - Payment due date

### 4. Preview Templates

1. Click the **Preview** button on any template card
2. View the rendered template with sample data
3. Check formatting and merge field placement

### 5. Manage Versions

1. Click **Versions** on a template card
2. View all previous versions with timestamps
3. Click the restore icon to revert to a previous version
4. A new version is created when you restore

### 6. Duplicate Templates

1. Click the menu icon (⋮) on a template card
2. Select **Duplicate**
3. A copy is created with `_copy` suffix
4. Edit the duplicate as needed

## Default Templates

The system includes these default templates:

1. **Order Confirmation** (`order_confirmation`)
   - Sent when customer orders are confirmed
   - Variables: customer_name, order_number, order_date, total_amount, delivery_date

2. **Invoice Notification** (`invoice_notification`)
   - Sent when invoices are generated
   - Variables: customer_name, invoice_number, invoice_date, due_date, total_amount

3. **Payment Reminder** (`payment_reminder`)
   - Sent for overdue payments
   - Variables: customer_name, invoice_number, invoice_date, due_date, amount_due, days_overdue

4. **Low Stock Alert** (`low_stock_alert`)
   - Sent when inventory is low
   - Variables: recipient_name, product_name, product_sku, current_stock, reorder_point, warehouse_name

5. **Purchase Order Sent** (`purchase_order_sent`)
   - Sent to suppliers with PO details
   - Variables: supplier_name, po_number, po_date, expected_delivery, total_amount

## Template Categories

Templates are organized into categories:

- **Sales**: Order confirmations, quotations, delivery notifications
- **Finance**: Invoices, payment reminders, receipts
- **Procurement**: Purchase orders, supplier communications
- **Inventory**: Stock alerts, reorder notifications
- **System**: System notifications, alerts

## Best Practices

### 1. Template Design

- **Keep it simple**: Use clean, readable HTML
- **Mobile-friendly**: Ensure templates work on mobile devices
- **Brand consistency**: Use company colors and logo
- **Clear CTAs**: Include clear call-to-action buttons
- **Test thoroughly**: Preview before using in production

### 2. Merge Fields

- **Use descriptive names**: `customer_name` not `cn`
- **Document variables**: Add descriptions for complex fields
- **Provide defaults**: Handle missing data gracefully
- **Format appropriately**: Use proper formatting for dates, currency

### 3. Version Control

- **Add change notes**: Document what changed in each version
- **Test before deploying**: Preview new versions before activating
- **Keep history**: Don't delete old versions
- **Restore carefully**: Restoring creates a new version

### 4. Content Guidelines

- **Professional tone**: Maintain professional language
- **Clear subject lines**: Make subjects descriptive
- **Include essentials**: Company name, contact info, unsubscribe
- **Legal compliance**: Include required legal text
- **Personalization**: Use merge fields for personal touch

## HTML Template Example

```html
<!DOCTYPE html>
<html>
<head>
  <meta charset="UTF-8">
  <meta name="viewport" content="width=device-width, initial-scale=1.0">
  <title>{{subject}}</title>
</head>
<body style="font-family: Arial, sans-serif; line-height: 1.6; color: #333;">
  <div style="max-width: 600px; margin: 0 auto; padding: 20px;">
    <h1 style="color: #2c3e50;">{{company_name}}</h1>
    
    <h2>Order Confirmation</h2>
    
    <p>Dear {{customer_name}},</p>
    
    <p>Thank you for your order! We're pleased to confirm that we've received your order and it's being processed.</p>
    
    <div style="background: #f8f9fa; padding: 15px; border-radius: 5px; margin: 20px 0;">
      <h3 style="margin-top: 0;">Order Details</h3>
      <p><strong>Order Number:</strong> {{order_number}}</p>
      <p><strong>Order Date:</strong> {{order_date}}</p>
      <p><strong>Total Amount:</strong> {{total_amount}}</p>
      <p><strong>Expected Delivery:</strong> {{delivery_date}}</p>
    </div>
    
    <p>You can track your order status in your account dashboard.</p>
    
    <p>If you have any questions, please don't hesitate to contact us.</p>
    
    <p>Best regards,<br>
    {{company_name}} Team</p>
    
    <hr style="border: none; border-top: 1px solid #ddd; margin: 30px 0;">
    
    <p style="font-size: 12px; color: #666;">
      This is an automated message. Please do not reply to this email.
    </p>
  </div>
</body>
</html>
```

## Integration with ERP Modules

### Sales Module

```typescript
import { emailTemplateService } from '@/lib/services/email-templates';

// Send order confirmation
const sendOrderConfirmation = async (order: SalesOrder) => {
  const rendered = await emailTemplateService.renderTemplate({
    template_code: 'order_confirmation',
    company_id: order.company_id,
    variables: {
      customer_name: order.customer.name,
      order_number: order.so_number,
      order_date: formatDate(order.order_date),
      total_amount: formatCurrency(order.total_amount),
      delivery_date: formatDate(order.delivery_date),
      company_name: company.name,
    },
  });
  
  // Send email using your email service
  await sendEmail({
    to: order.customer.email,
    subject: rendered.subject,
    html: rendered.body_html,
    text: rendered.body_text,
  });
};
```

### Finance Module

```typescript
// Send invoice notification
const sendInvoiceNotification = async (invoice: Invoice) => {
  const rendered = await emailTemplateService.renderTemplate({
    template_code: 'invoice_notification',
    company_id: invoice.company_id,
    variables: {
      customer_name: invoice.customer.name,
      invoice_number: invoice.invoice_number,
      invoice_date: formatDate(invoice.invoice_date),
      due_date: formatDate(invoice.due_date),
      total_amount: formatCurrency(invoice.total_amount),
      company_name: company.name,
    },
  });
  
  await sendEmail({
    to: invoice.customer.email,
    subject: rendered.subject,
    html: rendered.body_html,
    attachments: [{ filename: 'invoice.pdf', content: invoicePdf }],
  });
};
```

### Inventory Module

```typescript
// Send low stock alert
const sendLowStockAlert = async (product: Product, warehouse: Warehouse) => {
  const rendered = await emailTemplateService.renderTemplate({
    template_code: 'low_stock_alert',
    company_id: product.company_id,
    variables: {
      recipient_name: warehouse.manager_name,
      product_name: product.name,
      product_sku: product.sku,
      current_stock: product.current_stock.toString(),
      reorder_point: product.reorder_point.toString(),
      warehouse_name: warehouse.name,
      company_name: company.name,
    },
  });
  
  await sendEmail({
    to: warehouse.manager_email,
    subject: rendered.subject,
    html: rendered.body_html,
  });
};
```

## API Reference

### Get Templates

```typescript
const templates = await emailTemplateService.getTemplates(companyId, {
  category: 'sales',
  active_only: true,
});
```

### Get Template by Code

```typescript
const template = await emailTemplateService.getTemplateByCode(
  companyId,
  'order_confirmation'
);
```

### Create Template

```typescript
const template = await emailTemplateService.createTemplate({
  company_id: companyId,
  template_code: 'custom_template',
  template_name: 'Custom Template',
  category: 'sales',
  subject: 'Hello {{customer_name}}',
  body_html: '<p>Hello {{customer_name}}</p>',
  created_by: userId,
});
```

### Update Template

```typescript
await emailTemplateService.updateTemplate(templateId, {
  template_name: 'Updated Name',
  subject: 'New Subject',
  body_html: '<p>New content</p>',
  updated_by: userId,
  change_notes: 'Updated subject and content',
});
```

### Render Template

```typescript
const rendered = await emailTemplateService.renderTemplate({
  template_id: templateId,
  company_id: companyId,
  variables: {
    customer_name: 'John Doe',
    order_number: 'SO-001',
  },
});

console.log(rendered.subject); // Rendered subject
console.log(rendered.body_html); // Rendered HTML
console.log(rendered.missing_variables); // Any missing variables
```

### Preview Template

```typescript
const preview = await emailTemplateService.previewTemplate(templateId, {
  customer_name: 'Sample Customer',
});
```

### Get Versions

```typescript
const versions = await emailTemplateService.getTemplateVersions(templateId);
```

### Restore Version

```typescript
await emailTemplateService.restoreVersion(templateId, versionNumber, userId);
```

## Troubleshooting

### Template Not Rendering

**Problem**: Variables not being replaced

**Solution**:
- Check variable syntax: `{{variable_name}}`
- Ensure no spaces inside braces
- Verify variable names match exactly
- Check that variables are provided in render call

### HTML Not Displaying Correctly

**Problem**: HTML tags showing as text

**Solution**:
- Use `body_html` field, not `body_text`
- Ensure proper HTML structure
- Test in email client preview
- Check for unclosed tags

### Version History Not Saving

**Problem**: Versions not appearing in history

**Solution**:
- Ensure content actually changed
- Check database permissions
- Verify version table exists
- Review error logs

### Cannot Delete Template

**Problem**: Delete button disabled

**Solution**:
- Default templates cannot be deleted
- Check if template is in use
- Verify user permissions
- Duplicate and modify instead

## Support

For issues or questions:
1. Check this documentation
2. Review error messages in browser console
3. Check database logs
4. Contact system administrator

## Related Documentation

- [Notification System](./NOTIFICATION_SYSTEM_QUICK_START.md)
- [Workflow Configuration](./WORKFLOW_CONFIGURATION_QUICK_START.md)
- [System Settings](./SYSTEM_SETTINGS_QUICK_START.md)
