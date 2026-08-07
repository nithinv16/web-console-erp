# Notification Configuration - Quick Start Guide

## Overview

The Notification Configuration module provides a comprehensive admin interface for managing notification triggers, templates, recipient rules, and delivery channels across the ERP system.

**Requirements:** 15.7

## Features

### 1. Notification Triggers
- Configure when notifications are sent
- Enable/disable specific triggers
- Define conditions for notification delivery
- Support for multiple event types

### 2. Notification Templates
- Create and manage notification templates
- Support for multiple notification types (email, SMS, in-app, push)
- Template variables for dynamic content
- Template versioning and activation

### 3. Recipient Rules
- Define who receives notifications
- Support for role-based recipients
- User-specific recipients
- Department-based recipients
- Custom recipient rules

### 4. Delivery Channels
- Configure notification channels per trigger
- Support for:
  - In-app notifications
  - Email notifications
  - SMS notifications
  - Push notifications
- Channel-specific settings

## Available Triggers

### Workflow Triggers
- **Approval Required**: When documents require approval
- **Task Assigned**: When tasks are assigned to users

### Inventory Triggers
- **Low Stock Alert**: When inventory falls below reorder point
- **Expiry Alert**: When products approach expiry date

### Financial Triggers
- **Payment Overdue**: When invoices become overdue

### Sales Triggers
- **Order Confirmed**: When sales orders are confirmed
- **Order Shipped**: When orders are shipped

### Procurement Triggers
- **Purchase Order Approved**: When POs are approved

### System Triggers
- **System Alert**: Critical system notifications

## Usage

### Accessing Notification Configuration

Navigate to: **Settings → Notifications**

### Configuring Triggers

1. Go to the **Triggers** tab
2. Find the trigger you want to configure
3. Toggle the switch to enable/disable
4. Click the edit icon to configure:
   - Recipient rules
   - Delivery channels
   - Conditions

### Managing Templates

1. Go to the **Templates** tab
2. Click **Add Template** to create new
3. Fill in template details:
   - Template name and code
   - Notification type
   - Subject (for email/push)
   - Body template with variables
4. Use `{{variable_name}}` for dynamic content
5. Save the template

### Setting Up Recipients

1. Go to the **Recipients** tab
2. Select a trigger to configure
3. Add recipient rules:
   - **Role**: Send to users with specific roles
   - **User**: Send to specific users
   - **Department**: Send to department members
   - **Custom**: Custom recipient logic

### Configuring Channels

1. Go to the **Channels** tab
2. For each trigger, select delivery channels:
   - ☑️ In-App: Show in notification center
   - ☑️ Email: Send email notification
   - ☑️ SMS: Send SMS notification
   - ☑️ Push: Send push notification

## Template Variables

### Common Variables

All templates support these common variables:
- `{{user_name}}`: Recipient's name
- `{{company_name}}`: Company name
- `{{date}}`: Current date
- `{{time}}`: Current time

### Approval Required
- `{{approver_name}}`: Name of approver
- `{{entity_type}}`: Type of document (PO, SO, etc.)
- `{{entity_number}}`: Document number
- `{{amount}}`: Document amount
- `{{requester_name}}`: Name of requester
- `{{request_date}}`: Request date

### Low Stock Alert
- `{{product_name}}`: Product name
- `{{product_sku}}`: Product SKU
- `{{current_quantity}}`: Current stock level
- `{{reorder_point}}`: Reorder point threshold
- `{{warehouse_name}}`: Warehouse name

### Expiry Alert
- `{{product_name}}`: Product name
- `{{batch_number}}`: Batch number
- `{{expiry_date}}`: Expiry date
- `{{days_until_expiry}}`: Days remaining
- `{{quantity}}`: Quantity expiring
- `{{warehouse_name}}`: Warehouse name

### Payment Overdue
- `{{customer_name}}`: Customer name
- `{{invoice_number}}`: Invoice number
- `{{invoice_date}}`: Invoice date
- `{{due_date}}`: Due date
- `{{amount}}`: Invoice amount
- `{{days_overdue}}`: Days overdue

## Example Templates

### Email Template - Approval Required

```
Subject: Approval Required: {{entity_type}} {{entity_number}}

Dear {{approver_name}},

A {{entity_type}} ({{entity_number}}) requires your approval.

Amount: {{amount}}
Requested by: {{requester_name}}
Date: {{request_date}}

Please review and approve/reject at your earliest convenience.

Best regards,
{{company_name}}
```

### SMS Template - Low Stock Alert

```
Low Stock Alert: {{product_name}} ({{product_sku}})
Current: {{current_quantity}}
Reorder Point: {{reorder_point}}
Warehouse: {{warehouse_name}}
```

### In-App Template - Order Shipped

```
Order {{order_number}} has been shipped!

Tracking Number: {{tracking_number}}
Carrier: {{carrier_name}}
Expected Delivery: {{expected_delivery_date}}

Click to view details.
```

## Best Practices

### 1. Template Design
- Keep messages concise and clear
- Use descriptive subject lines
- Include relevant action links
- Test templates before activation

### 2. Recipient Rules
- Use role-based rules for scalability
- Avoid hardcoding user IDs
- Consider notification frequency
- Respect user preferences

### 3. Channel Selection
- Use in-app for immediate actions
- Use email for detailed information
- Use SMS for urgent alerts only
- Use push for mobile users

### 4. Trigger Configuration
- Enable only necessary triggers
- Set appropriate conditions
- Monitor notification volume
- Review and optimize regularly

## Integration with User Preferences

The notification configuration works in conjunction with user preferences:

1. **System Configuration** (Admin):
   - Defines available triggers
   - Creates templates
   - Sets default channels
   - Configures recipient rules

2. **User Preferences** (Individual):
   - Enable/disable channels per category
   - Set delivery frequency
   - Configure quiet hours
   - Override system defaults

Users can override system settings in their personal notification preferences, but cannot enable notifications that are disabled at the system level.

## API Integration

### Triggering Notifications Programmatically

```typescript
import { notificationService } from '@/lib/services/notification';

// Send notification from template
await notificationService.sendNotificationFromTemplate({
  company_id: 'company-uuid',
  user_id: 'user-uuid',
  template_code: 'approval_required',
  variables: {
    approver_name: 'John Doe',
    entity_type: 'Purchase Order',
    entity_number: 'PO-2024-001',
    amount: '$5,000',
    requester_name: 'Jane Smith',
    request_date: '2024-01-15',
  },
  priority: 'high',
  reference_type: 'purchase_order',
  reference_id: 'po-uuid',
});

// Create custom notification
await notificationService.createNotification({
  company_id: 'company-uuid',
  user_id: 'user-uuid',
  notification_type: 'in_app',
  priority: 'normal',
  category: 'custom_alert',
  title: 'Custom Alert',
  message: 'This is a custom notification',
  data: { custom_field: 'value' },
});
```

## Troubleshooting

### Notifications Not Sending

1. Check trigger is enabled
2. Verify template is active
3. Confirm recipient rules are configured
4. Check user preferences allow the channel
5. Verify quiet hours settings

### Template Variables Not Rendering

1. Ensure variable names match exactly
2. Check variable is passed in API call
3. Verify template syntax: `{{variable_name}}`
4. Test with sample data

### Users Not Receiving Notifications

1. Check user has enabled the channel
2. Verify user is in recipient rules
3. Check notification preferences
4. Verify email/phone number is valid
5. Check quiet hours configuration

## Security Considerations

- Only administrators can configure system-level notifications
- Templates are company-specific
- Recipient rules respect RBAC permissions
- Sensitive data should not be in templates
- Audit logs track all configuration changes

## Performance Tips

- Limit number of active triggers
- Use batch notifications for bulk operations
- Configure appropriate retry limits
- Monitor notification queue
- Clean up old notifications regularly

## Related Documentation

- [Notification System Quick Start](./NOTIFICATION_SYSTEM_QUICK_START.md)
- [Workflow Engine Quick Start](./WORKFLOW_ENGINE_QUICK_START.md)
- [Email Template Management](./EMAIL_TEMPLATE_MANAGEMENT.md)

## Support

For issues or questions:
1. Check this documentation
2. Review notification logs
3. Test with sample data
4. Contact system administrator
