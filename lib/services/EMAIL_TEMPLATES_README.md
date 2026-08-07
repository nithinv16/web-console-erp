# Email Template Service

## Overview

The `EmailTemplateService` provides comprehensive email template management with merge fields, versioning, and preview capabilities. It enables dynamic email generation throughout the ERP system.

## Features

- ✅ Template CRUD operations
- ✅ Merge field support with `{{variable}}` syntax
- ✅ Automatic version history
- ✅ Template preview with sample data
- ✅ Template duplication
- ✅ Category organization
- ✅ Variable extraction and validation
- ✅ HTML and plain text support
- ✅ Default template system

## Installation

### 1. Run Database Migration

```bash
psql -U postgres -d your_database -f sql/email_templates_migration.sql
```

This creates:
- `email_templates` table
- `email_template_versions` table
- `email_template_categories` table
- Default categories and templates
- RLS policies

### 2. Import Service

```typescript
import { emailTemplateService } from '@/lib/services/email-templates';
```

## Core Concepts

### Templates

Templates are reusable email layouts with merge fields for dynamic content.

**Key Properties**:
- `template_code`: Unique identifier
- `template_name`: Display name
- `subject`: Email subject with merge fields
- `body_html`: HTML email content
- `body_text`: Plain text alternative
- `variables`: Array of variable names
- `merge_fields`: Variable metadata
- `version`: Current version number
- `is_active`: Whether template is active
- `is_default`: System default template

### Merge Fields

Merge fields are placeholders in templates that get replaced with actual data.

**Syntax**: `{{variable_name}}`

**Example**:
```html
<p>Dear {{customer_name}},</p>
<p>Your order {{order_number}} totaling {{total_amount}} has been confirmed.</p>
```

### Versioning

Every content change creates a new version. Version history is maintained for audit and rollback.

**Version Triggers**:
- Subject change
- Body HTML change
- Body text change

### Categories

Templates are organized into categories for better organization:
- Sales
- Finance
- Procurement
- Inventory
- System

## API Reference

### Get Templates

```typescript
getTemplates(
  companyId: string,
  options?: {
    category?: string;
    active_only?: boolean;
    include_default?: boolean;
  }
): Promise<EmailTemplate[]>
```

**Example**:
```typescript
// Get all active sales templates
const templates = await emailTemplateService.getTemplates(companyId, {
  category: 'sales',
  active_only: true,
});
```

### Get Template by Code

```typescript
getTemplateByCode(
  companyId: string,
  templateCode: string
): Promise<EmailTemplate | null>
```

**Example**:
```typescript
const template = await emailTemplateService.getTemplateByCode(
  companyId,
  'order_confirmation'
);
```

### Create Template

```typescript
createTemplate(
  input: CreateEmailTemplateInput
): Promise<EmailTemplate>
```

**Example**:
```typescript
const template = await emailTemplateService.createTemplate({
  company_id: companyId,
  template_code: 'welcome_email',
  template_name: 'Welcome Email',
  category: 'system',
  description: 'Sent to new customers',
  subject: 'Welcome to {{company_name}}!',
  body_html: `
    <html>
      <body>
        <h1>Welcome {{customer_name}}!</h1>
        <p>Thank you for joining {{company_name}}.</p>
      </body>
    </html>
  `,
  body_text: 'Welcome {{customer_name}}! Thank you for joining {{company_name}}.',
  is_active: true,
  created_by: userId,
});
```

### Update Template

```typescript
updateTemplate(
  templateId: string,
  input: UpdateEmailTemplateInput
): Promise<EmailTemplate>
```

**Example**:
```typescript
await emailTemplateService.updateTemplate(templateId, {
  template_name: 'Updated Welcome Email',
  subject: 'Welcome aboard, {{customer_name}}!',
  body_html: '<html>...</html>',
  updated_by: userId,
  change_notes: 'Updated subject line and greeting',
});
```

### Delete Template

```typescript
deleteTemplate(templateId: string): Promise<void>
```

**Example**:
```typescript
await emailTemplateService.deleteTemplate(templateId);
```

**Note**: Default templates cannot be deleted.

### Duplicate Template

```typescript
duplicateTemplate(
  templateId: string,
  newCode: string,
  newName: string,
  userId?: string
): Promise<EmailTemplate>
```

**Example**:
```typescript
const duplicate = await emailTemplateService.duplicateTemplate(
  originalTemplateId,
  'order_confirmation_v2',
  'Order Confirmation V2',
  userId
);
```

### Render Template

```typescript
renderTemplate(
  input: RenderTemplateInput
): Promise<RenderedTemplate>
```

**Example**:
```typescript
const rendered = await emailTemplateService.renderTemplate({
  template_code: 'order_confirmation',
  company_id: companyId,
  variables: {
    customer_name: 'John Doe',
    order_number: 'SO-12345',
    order_date: '2024-01-15',
    total_amount: '$1,234.56',
    delivery_date: '2024-01-20',
    company_name: 'Acme Corp',
  },
});

console.log(rendered.subject); // "Order Confirmation - SO-12345"
console.log(rendered.body_html); // Rendered HTML
console.log(rendered.missing_variables); // []
```

### Preview Template

```typescript
previewTemplate(
  templateId: string,
  sampleData?: Record<string, any>
): Promise<RenderedTemplate>
```

**Example**:
```typescript
// Preview with custom sample data
const preview = await emailTemplateService.previewTemplate(templateId, {
  customer_name: 'Jane Smith',
  order_number: 'SO-99999',
});

// Preview with auto-generated sample data
const preview = await emailTemplateService.previewTemplate(templateId);
```

### Get Template Versions

```typescript
getTemplateVersions(
  templateId: string
): Promise<EmailTemplateVersion[]>
```

**Example**:
```typescript
const versions = await emailTemplateService.getTemplateVersions(templateId);

versions.forEach(v => {
  console.log(`Version ${v.version}: ${v.change_notes}`);
});
```

### Restore Version

```typescript
restoreVersion(
  templateId: string,
  versionNumber: number,
  userId?: string
): Promise<EmailTemplate>
```

**Example**:
```typescript
// Restore to version 3
await emailTemplateService.restoreVersion(templateId, 3, userId);
```

**Note**: Restoring creates a new version with the old content.

### Get Categories

```typescript
getCategories(companyId: string): Promise<EmailTemplateCategory[]>
```

**Example**:
```typescript
const categories = await emailTemplateService.getCategories(companyId);
```

### Test Template

```typescript
testTemplate(
  templateId: string,
  testData: Record<string, any>
): Promise<{ success: boolean; rendered?: RenderedTemplate; error?: string }>
```

**Example**:
```typescript
const result = await emailTemplateService.testTemplate(templateId, {
  company_id: companyId,
  customer_name: 'Test User',
  order_number: 'TEST-001',
});

if (result.success) {
  console.log('Template renders successfully');
} else {
  console.error('Template error:', result.error);
}
```

## Usage Examples

### Sales Order Confirmation

```typescript
import { emailTemplateService } from '@/lib/services/email-templates';
import { sendEmail } from '@/lib/services/email';

async function sendOrderConfirmation(order: SalesOrder) {
  // Render template
  const rendered = await emailTemplateService.renderTemplate({
    template_code: 'order_confirmation',
    company_id: order.company_id,
    variables: {
      customer_name: order.customer.name,
      order_number: order.so_number,
      order_date: formatDate(order.order_date),
      total_amount: formatCurrency(order.total_amount),
      delivery_date: formatDate(order.delivery_date),
      company_name: order.company.name,
    },
  });

  // Send email
  await sendEmail({
    to: order.customer.email,
    subject: rendered.subject,
    html: rendered.body_html,
    text: rendered.body_text,
  });
}
```

### Invoice Notification

```typescript
async function sendInvoiceNotification(invoice: Invoice) {
  const rendered = await emailTemplateService.renderTemplate({
    template_code: 'invoice_notification',
    company_id: invoice.company_id,
    variables: {
      customer_name: invoice.customer.name,
      invoice_number: invoice.invoice_number,
      invoice_date: formatDate(invoice.invoice_date),
      due_date: formatDate(invoice.due_date),
      total_amount: formatCurrency(invoice.total_amount),
      company_name: invoice.company.name,
    },
  });

  await sendEmail({
    to: invoice.customer.email,
    subject: rendered.subject,
    html: rendered.body_html,
    attachments: [
      {
        filename: `invoice-${invoice.invoice_number}.pdf`,
        content: await generateInvoicePDF(invoice),
      },
    ],
  });
}
```

### Payment Reminder

```typescript
async function sendPaymentReminder(invoice: Invoice) {
  const daysOverdue = calculateDaysOverdue(invoice.due_date);
  
  const rendered = await emailTemplateService.renderTemplate({
    template_code: 'payment_reminder',
    company_id: invoice.company_id,
    variables: {
      customer_name: invoice.customer.name,
      invoice_number: invoice.invoice_number,
      invoice_date: formatDate(invoice.invoice_date),
      due_date: formatDate(invoice.due_date),
      amount_due: formatCurrency(invoice.balance_amount),
      days_overdue: daysOverdue.toString(),
      company_name: invoice.company.name,
    },
  });

  await sendEmail({
    to: invoice.customer.email,
    subject: rendered.subject,
    html: rendered.body_html,
    priority: 'high',
  });
}
```

### Low Stock Alert

```typescript
async function sendLowStockAlert(
  product: Product,
  warehouse: Warehouse,
  currentStock: number
) {
  const rendered = await emailTemplateService.renderTemplate({
    template_code: 'low_stock_alert',
    company_id: product.company_id,
    variables: {
      recipient_name: warehouse.manager_name,
      product_name: product.name,
      product_sku: product.sku,
      current_stock: currentStock.toString(),
      reorder_point: product.reorder_point.toString(),
      warehouse_name: warehouse.name,
      company_name: product.company.name,
    },
  });

  await sendEmail({
    to: warehouse.manager_email,
    subject: rendered.subject,
    html: rendered.body_html,
    priority: 'high',
  });
}
```

### Custom Template Creation

```typescript
async function createCustomTemplate() {
  const template = await emailTemplateService.createTemplate({
    company_id: companyId,
    template_code: 'shipment_notification',
    template_name: 'Shipment Notification',
    category: 'sales',
    description: 'Sent when order is shipped',
    subject: 'Your order {{order_number}} has been shipped!',
    body_html: `
      <!DOCTYPE html>
      <html>
      <head>
        <style>
          body { font-family: Arial, sans-serif; }
          .container { max-width: 600px; margin: 0 auto; padding: 20px; }
          .header { background: #4CAF50; color: white; padding: 20px; }
          .content { padding: 20px; }
          .tracking { background: #f5f5f5; padding: 15px; margin: 20px 0; }
        </style>
      </head>
      <body>
        <div class="container">
          <div class="header">
            <h1>Order Shipped!</h1>
          </div>
          <div class="content">
            <p>Dear {{customer_name}},</p>
            <p>Great news! Your order has been shipped and is on its way to you.</p>
            <div class="tracking">
              <strong>Tracking Information:</strong><br>
              Order Number: {{order_number}}<br>
              Tracking Number: {{tracking_number}}<br>
              Carrier: {{carrier_name}}<br>
              Expected Delivery: {{expected_delivery}}
            </div>
            <p>You can track your shipment using the tracking number above.</p>
            <p>Thank you for your business!</p>
            <p>Best regards,<br>{{company_name}}</p>
          </div>
        </div>
      </body>
      </html>
    `,
    body_text: `
      Dear {{customer_name}},
      
      Your order has been shipped!
      
      Order Number: {{order_number}}
      Tracking Number: {{tracking_number}}
      Carrier: {{carrier_name}}
      Expected Delivery: {{expected_delivery}}
      
      Thank you for your business!
      
      Best regards,
      {{company_name}}
    `,
    is_active: true,
    created_by: userId,
  });

  console.log('Template created:', template.id);
}
```

## Variable Types and Formatting

The service automatically infers variable types based on naming conventions:

| Variable Name Pattern | Inferred Type | Example |
|-----------------------|---------------|---------|
| `*_date` | date | `order_date` |
| `*_amount`, `*_price`, `*_total` | currency | `total_amount` |
| `*_quantity`, `*_count` | number | `item_quantity` |
| `is_*`, `has_*` | boolean | `is_active` |
| `*_name`, `*_email`, etc. | text | `customer_name` |

## Best Practices

### 1. Template Design

```typescript
// ✅ Good: Clean, semantic HTML
const goodTemplate = `
  <html>
    <body style="font-family: Arial, sans-serif;">
      <h1>{{title}}</h1>
      <p>{{content}}</p>
    </body>
  </html>
`;

// ❌ Bad: Inline styles everywhere, complex structure
const badTemplate = `
  <div style="..."><span style="...">...</span></div>
`;
```

### 2. Variable Naming

```typescript
// ✅ Good: Descriptive, consistent
const variables = {
  customer_name: 'John Doe',
  order_number: 'SO-001',
  total_amount: '$100.00',
};

// ❌ Bad: Cryptic, inconsistent
const variables = {
  cn: 'John Doe',
  orderNo: 'SO-001',
  amt: '$100.00',
};
```

### 3. Error Handling

```typescript
// ✅ Good: Handle missing variables
try {
  const rendered = await emailTemplateService.renderTemplate({
    template_code: 'order_confirmation',
    company_id: companyId,
    variables: orderData,
  });
  
  if (rendered.missing_variables.length > 0) {
    console.warn('Missing variables:', rendered.missing_variables);
  }
  
  await sendEmail(rendered);
} catch (error) {
  console.error('Failed to send email:', error);
  // Handle error appropriately
}
```

### 4. Version Management

```typescript
// ✅ Good: Add meaningful change notes
await emailTemplateService.updateTemplate(templateId, {
  subject: 'New subject line',
  updated_by: userId,
  change_notes: 'Updated subject to be more engaging based on A/B test results',
});

// ❌ Bad: No change notes
await emailTemplateService.updateTemplate(templateId, {
  subject: 'New subject line',
});
```

### 5. Testing

```typescript
// ✅ Good: Test before deploying
const testResult = await emailTemplateService.testTemplate(templateId, {
  company_id: companyId,
  ...sampleData,
});

if (!testResult.success) {
  console.error('Template test failed:', testResult.error);
  return;
}

// Preview with real-looking data
const preview = await emailTemplateService.previewTemplate(templateId);
console.log('Preview:', preview.body_html);
```

## Troubleshooting

### Variables Not Replacing

**Problem**: `{{variable_name}}` appears in rendered email

**Causes**:
- Variable not provided in render call
- Typo in variable name
- Extra spaces in braces

**Solution**:
```typescript
// Check missing variables
const rendered = await emailTemplateService.renderTemplate({...});
console.log('Missing:', rendered.missing_variables);

// Ensure exact match
variables: {
  customer_name: 'John', // Must match {{customer_name}}
}
```

### HTML Not Rendering

**Problem**: HTML tags show as text

**Solution**:
```typescript
// Use body_html, not body_text
await sendEmail({
  html: rendered.body_html, // ✅ Correct
  text: rendered.body_text,  // Plain text version
});
```

### Version Not Created

**Problem**: Updates don't create new versions

**Cause**: Only content changes trigger versions

**Solution**:
```typescript
// These create versions:
- subject change
- body_html change
- body_text change

// These don't:
- template_name change
- description change
- is_active change
```

## Performance Considerations

### Caching

```typescript
// Cache frequently used templates
const templateCache = new Map<string, EmailTemplate>();

async function getCachedTemplate(code: string) {
  if (!templateCache.has(code)) {
    const template = await emailTemplateService.getTemplateByCode(companyId, code);
    if (template) {
      templateCache.set(code, template);
    }
  }
  return templateCache.get(code);
}
```

### Batch Operations

```typescript
// Render multiple templates efficiently
async function sendBulkEmails(recipients: Recipient[]) {
  const template = await emailTemplateService.getTemplateByCode(
    companyId,
    'bulk_notification'
  );
  
  const emails = await Promise.all(
    recipients.map(async (recipient) => {
      const rendered = await emailTemplateService.renderTemplate({
        template_id: template.id,
        company_id: companyId,
        variables: {
          recipient_name: recipient.name,
          ...recipient.data,
        },
      });
      
      return {
        to: recipient.email,
        subject: rendered.subject,
        html: rendered.body_html,
      };
    })
  );
  
  await sendBulkEmails(emails);
}
```

## Related Services

- [Notification Service](./NOTIFICATION_SERVICE_README.md) - In-app notifications
- [Workflow Engine](./WORKFLOW_ENGINE_README.md) - Automated workflows
- [Settings Service](./SETTINGS_SERVICE_README.md) - System configuration

## Support

For issues or questions:
1. Check error messages and logs
2. Verify database schema is up to date
3. Test with simple templates first
4. Review this documentation
5. Contact system administrator
