# Email Templates - Installation Guide

## Quick Installation

Follow these steps to install the Email Template Management system in your ERP.

## Prerequisites

- PostgreSQL database with Supabase
- Next.js 14 application
- Material-UI v5
- Existing ERP tables (companies, profiles)

## Installation Steps

### 1. Run Database Migration

Execute the SQL migration to create required tables:

```bash
# Using psql
psql -U postgres -d your_database -f sql/email_templates_migration.sql

# Or using Supabase CLI
supabase db push
```

This creates:
- `email_templates` table
- `email_template_versions` table
- `email_template_categories` table
- Default categories (Sales, Finance, Procurement, Inventory, System)
- Default templates (Order Confirmation, Invoice, Payment Reminder, etc.)
- RLS policies for security

### 2. Verify Database Setup

Check that tables were created successfully:

```sql
-- Check tables exist
SELECT table_name 
FROM information_schema.tables 
WHERE table_name LIKE 'email_template%';

-- Check default categories
SELECT code, name FROM email_template_categories;

-- Check default templates
SELECT template_code, template_name, category 
FROM email_templates 
WHERE is_default = true;
```

Expected output:
- 3 tables created
- 5 categories (sales, procurement, finance, inventory, system)
- 5 default templates

### 3. Verify Service Files

Ensure these files exist in your project:

```
lib/services/
  ├── email-templates.ts          ✓ Service implementation
  └── EMAIL_TEMPLATES_README.md   ✓ Service documentation

app/settings/email-templates/
  └── page.tsx                     ✓ UI component

sql/
  └── email_templates_migration.sql ✓ Database schema
```

### 4. Test the Service

Create a test script to verify the service works:

```typescript
// test-email-templates.ts
import { emailTemplateService } from '@/lib/services/email-templates';

async function testEmailTemplates() {
  const companyId = 'your-company-id';
  
  // Test 1: Get templates
  console.log('Test 1: Getting templates...');
  const templates = await emailTemplateService.getTemplates(companyId);
  console.log(`✓ Found ${templates.length} templates`);
  
  // Test 2: Get template by code
  console.log('\nTest 2: Getting template by code...');
  const template = await emailTemplateService.getTemplateByCode(
    companyId,
    'order_confirmation'
  );
  console.log(`✓ Found template: ${template?.template_name}`);
  
  // Test 3: Render template
  console.log('\nTest 3: Rendering template...');
  const rendered = await emailTemplateService.renderTemplate({
    template_code: 'order_confirmation',
    company_id: companyId,
    variables: {
      customer_name: 'John Doe',
      order_number: 'SO-12345',
      order_date: '2024-01-15',
      total_amount: '$1,234.56',
      delivery_date: '2024-01-20',
      company_name: 'Test Company',
    },
  });
  console.log(`✓ Rendered subject: ${rendered.subject}`);
  console.log(`✓ Missing variables: ${rendered.missing_variables.length}`);
  
  // Test 4: Preview template
  console.log('\nTest 4: Previewing template...');
  const preview = await emailTemplateService.previewTemplate(template!.id);
  console.log(`✓ Preview generated successfully`);
  
  console.log('\n✅ All tests passed!');
}

testEmailTemplates().catch(console.error);
```

Run the test:

```bash
npx ts-node test-email-templates.ts
```

### 5. Access the UI

1. Start your Next.js development server:
   ```bash
   npm run dev
   ```

2. Navigate to the Email Templates page:
   ```
   http://localhost:3000/settings/email-templates
   ```

3. Verify you can see:
   - Template list with default templates
   - Category filter dropdown
   - Create Template button
   - Template cards with actions

### 6. Test UI Functionality

Test each feature:

1. **View Templates**
   - ✓ Templates load and display
   - ✓ Category filter works
   - ✓ Active/inactive toggle works

2. **Create Template**
   - ✓ Click "Create Template"
   - ✓ Fill in form fields
   - ✓ Add merge fields with `{{variable}}`
   - ✓ Save successfully

3. **Edit Template**
   - ✓ Click "Edit" on a template
   - ✓ Modify content
   - ✓ Save changes
   - ✓ New version created

4. **Preview Template**
   - ✓ Click "Preview"
   - ✓ See rendered HTML
   - ✓ Variables replaced with sample data

5. **View Versions**
   - ✓ Click "Versions"
   - ✓ See version history
   - ✓ Restore previous version

6. **Duplicate Template**
   - ✓ Open context menu (⋮)
   - ✓ Click "Duplicate"
   - ✓ New template created

## Configuration

### Environment Variables

No additional environment variables required. The system uses your existing Supabase configuration.

### Permissions

Ensure users have appropriate permissions:

```sql
-- Grant permissions to authenticated users
GRANT SELECT, INSERT, UPDATE, DELETE ON email_templates TO authenticated;
GRANT SELECT, INSERT ON email_template_versions TO authenticated;
GRANT SELECT, INSERT, UPDATE ON email_template_categories TO authenticated;
```

### Row Level Security

RLS policies are automatically created by the migration. Verify they're enabled:

```sql
-- Check RLS is enabled
SELECT tablename, rowsecurity 
FROM pg_tables 
WHERE tablename LIKE 'email_template%';

-- Should show rowsecurity = true for all tables
```

## Integration

### Integrate with Sales Module

```typescript
// In your sales order service
import { emailTemplateService } from '@/lib/services/email-templates';

async function sendOrderConfirmation(order: SalesOrder) {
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

  // Send email using your email service
  await sendEmail({
    to: order.customer.email,
    subject: rendered.subject,
    html: rendered.body_html,
    text: rendered.body_text,
  });
}
```

### Integrate with Finance Module

```typescript
// In your invoice service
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

## Troubleshooting

### Issue: Tables not created

**Solution**:
```bash
# Check if migration ran
SELECT * FROM pg_tables WHERE tablename = 'email_templates';

# If empty, run migration again
psql -U postgres -d your_database -f sql/email_templates_migration.sql
```

### Issue: RLS blocking access

**Solution**:
```sql
-- Check RLS policies
SELECT * FROM pg_policies WHERE tablename = 'email_templates';

-- Temporarily disable RLS for testing (NOT for production)
ALTER TABLE email_templates DISABLE ROW LEVEL SECURITY;
```

### Issue: Default templates not appearing

**Solution**:
```sql
-- Check if default templates exist
SELECT COUNT(*) FROM email_templates WHERE is_default = true;

-- If 0, re-run the INSERT statements from migration
-- Or manually insert default templates
```

### Issue: UI not loading

**Solution**:
1. Check browser console for errors
2. Verify Supabase client is configured
3. Check user has company_id set
4. Verify RLS policies allow access

### Issue: Variables not replacing

**Solution**:
1. Check variable syntax: `{{variable_name}}`
2. Ensure no spaces inside braces
3. Verify variable names match exactly
4. Check variables are provided in render call

## Verification Checklist

Use this checklist to verify installation:

- [ ] Database tables created
- [ ] Default categories exist (5 categories)
- [ ] Default templates exist (5 templates)
- [ ] RLS policies enabled
- [ ] Service files in place
- [ ] UI page accessible
- [ ] Can view templates
- [ ] Can create template
- [ ] Can edit template
- [ ] Can preview template
- [ ] Can view versions
- [ ] Can duplicate template
- [ ] Can delete template (non-default)
- [ ] Variables render correctly
- [ ] Integration works with other modules

## Next Steps

After successful installation:

1. **Customize Default Templates**
   - Edit templates to match your branding
   - Add your company logo
   - Adjust colors and styling

2. **Create Custom Templates**
   - Create templates for your specific needs
   - Add custom categories if needed
   - Document your templates

3. **Integrate with Modules**
   - Add email sending to sales orders
   - Add email sending to invoices
   - Add email sending to stock alerts

4. **Train Users**
   - Show admins how to create templates
   - Demonstrate merge fields
   - Explain versioning

5. **Monitor Usage**
   - Track which templates are used
   - Gather user feedback
   - Optimize based on usage

## Support

For issues or questions:
- Check [Quick Start Guide](./EMAIL_TEMPLATES_QUICK_START.md)
- Review [Service Documentation](./lib/services/EMAIL_TEMPLATES_README.md)
- Check [Completion Summary](./TASK_82_COMPLETION_SUMMARY.md)
- Contact system administrator

## Additional Resources

- **Quick Start Guide**: `EMAIL_TEMPLATES_QUICK_START.md`
- **Service Documentation**: `lib/services/EMAIL_TEMPLATES_README.md`
- **Completion Summary**: `TASK_82_COMPLETION_SUMMARY.md`
- **Database Schema**: `sql/email_templates_migration.sql`

---

**Installation Complete!** 🎉

Your Email Template Management system is now ready to use.
